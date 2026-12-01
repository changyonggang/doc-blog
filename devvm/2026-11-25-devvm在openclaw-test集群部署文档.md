# devvm 在 openclaw-test 集群的部署文档

> 日期：2026-11-25 ｜ devvm `0.2.0-rc.1` ｜ Lima `2.3.0` ｜ 部署物料：`devvm/deploy/openclaw-test/`
>
> 使用说明见同目录的 [2026-11-25-devvm使用说明.md](2026-11-25-devvm使用说明.md)。

## 当前状态

部署物料已经准备好，但**还没有部署到集群**。原因是开发机上没有 `kubectl`，没有 openclaw-test 的 kubeconfig，也没有 `docker` 可以构建并推送镜像。按第 3 节的步骤，在有集群权限和镜像构建条件的机器上执行即可。

已在开发机上核实的部分：

- devvm `0.2.0-rc.1` 和 Lima `2.3.0` 的 Release 包下载并通过 SHA-256 校验，`devvm --version`、`limactl --version` 运行正常。
- Dockerfile 里的 QEMU 包名取自 `devvm doctor` 在 Ubuntu 上给出的安装命令。
- 脚本通过 `bash -n` 语法检查，YAML 能正常解析。

还没验证、取决于集群的部分：

- 节点是否向 Pod 提供 `/dev/kvm`。这是硬性前提，第 3.1 节的预检 Pod 专门检查这一项。
- 节点出网能否访问 Ubuntu 镜像站、GitHub、mise、npm 和模型 API。

## 1. 部署形态

devvm 本身是本地 CLI，每个项目文件夹配一台 Lima 虚拟机。在 Linux 上，VM 由 QEMU + KVM 运行。放进 K8s 后，形态是“一个 Pod 当一台开发宿主机”：

```text
openclaw-test 节点（需有 /dev/kvm）
└── Pod devvm-host-0（privileged）
    ├── tini → entrypoint（root，配好 kvm 组后常驻）
    ├── 用户 dev ← kubectl exec ... devvm-shell
    │   └── devvm → limactl → QEMU(KVM) → 项目 VM（Ubuntu）
    │                └── 每台 VM 一个代理（broker + 受限 child）
    ├── /home/dev   ← PVC devvm-home（项目代码、~/.config/devvm，持久）
    └── /xdg        ← emptyDir（devvm 数据：镜像、VM 磁盘、Lima home、secrets、日志；Pod 重建即清空）
```

### 设计取舍

| 决策 | 原因 |
| --- | --- |
| `privileged: true` | QEMU 需要 `/dev/kvm`；devvm 的 `.git` 保护需要在 Pod 内创建 user namespace。两者都要求解除默认的设备和 seccomp 限制 |
| 以普通用户 `dev` 使用 | Lima 拒绝以 root 运行。entrypoint 读取 `/dev/kvm` 的 gid，建同 gid 的组并把 `dev` 加进去 |
| devvm 数据放 emptyDir（`XDG_DATA_HOME=/xdg`） | QEMU 的磁盘锁、qcow2 overlay 和 Lima、devvm 的 unix socket 都不适合放在 NAS（NFS）上，所以放节点本地盘 |
| 项目放 PVC（`/home/dev/projects`） | devvm 默认把项目目录读写挂进 VM，代码写在 PVC 上，Pod 重建也不会丢 |
| 只支持 x86_64 | 镜像只装了 `qemu-system-x86`。集群如果有 arm64 节点，需要另做镜像 |

### 代价与安全提示

- Pod 重建（节点驱逐、重启、`kubectl delete pod`）会清空 `/xdg`：所有 VM、已构建的镜像、`devvm secret` 保存的 token、agent 登录都会丢失，需要重新 `devvm setup` 和登录。代码只要放在 `/home/dev/projects` 下、并且用默认挂载模式（不加 `--clone`），就不会丢。
- privileged Pod 能访问节点的全部设备。这在测试集群里可以接受；不要把它当成多人共享的服务，也不要给不可信的人 exec 权限。
- devvm 的隔离保护的是**这个 Pod**，挡住的是 VM 里的代码，不保护节点：VM 里的代码碰不到 Pod 的 `$HOME`、其它项目和 token，但 Pod 本身是 privileged 的。

## 2. 物料清单

都在 `/home/gem/opencode-workspace/devvm/deploy/openclaw-test/`：

| 文件 | 作用 |
| --- | --- |
| `Dockerfile` | 基于 `ubuntu:24.04`，安装 QEMU、Lima 2.3.0、devvm 0.2.0-rc.1，均做 SHA-256 校验；创建用户 `dev`（uid 1000） |
| `entrypoint.sh` | 以 root 运行一次：把 `/dev/kvm` 的组加给 `dev`、初始化 PVC 里的 home，然后常驻 |
| `devvm-shell.sh` | 安装为 `/usr/local/bin/devvm-shell`：从 `kubectl exec`（root）切换到 `dev` 的登录 shell；带参数时以 `dev` 执行这条命令 |
| `profile-devvm.sh` | 安装为 `/etc/profile.d/devvm.sh`：设置 `XDG_DATA_HOME=/xdg` 等环境变量 |
| `preflight-pod.yaml` | 预检 Pod：检查 `/dev/kvm`、CPU 虚拟化标志、内核版本、user namespace 和出网连通性 |
| `devvm-host.yaml` | PVC `devvm-home`（50Gi）+ headless Service + StatefulSet `devvm-host` |

## 3. 部署步骤

下面假设你已经有 openclaw-test 的 kubeconfig，并选定一个有权限的命名空间：

```sh
export KUBECONFIG=/path/to/openclaw-test.kubeconfig
export NS=<你的命名空间>          # 例如团队已有的命名空间
kubectl -n "$NS" get pods          # 确认能访问
```

### 3.1 预检：确认节点有 KVM（必须先做）

```sh
cd devvm/deploy/openclaw-test
kubectl -n "$NS" apply -f preflight-pod.yaml
kubectl -n "$NS" logs -f devvm-preflight
```

正常输出类似：

```text
node kernel: 5.10.134-...  arch: x86_64
cpu virt flags (vmx/svm): 32 of 32 cpus
OK  /dev/kvm: crw-rw---- 1 root 36 10, 232 ... /dev/kvm
user namespaces: max_user_namespaces=...
NOTE kernel < 5.12: no mount_setattr, so .git protection is watch-only
egress cloud-images.ubuntu.com:443 reachable
...
```

如何判读：

- `FAIL /dev/kvm missing`：这个节点跑不了 devvm。把 `nodeName` 改成别的节点再试。如果所有节点都没有 KVM（云主机没开嵌套虚拟化、Pod 本身跑在 Kata 里等），devvm 在这个集群上部署不了，需要找集群管理员提供带 KVM 的节点，或者改用 macOS 或带 KVM 的 Linux 物理机。
- `cpu virt flags` 为 0：宿主没有暴露 VT-x/AMD-V，同样跑不了。
- `NOTE kernel < 5.12`：可以用，但 `.git` 保护只能“监视并报告”，做不到锁定。开发机的 5.10 内核就是这种情况。不可信仓库请用 `devvm --clone`。
- `egress ... unreachable`：节点出网受限。首次构建 base 镜像需要访问 Ubuntu 镜像站；工具链需要 GitHub 和 mise；agent 需要访问模型 API。如需走公司代理，见第 4 节。

测完删除预检 Pod：

```sh
kubectl -n "$NS" delete pod devvm-preflight
```

### 3.2 构建并推送镜像

在有 docker、能访问 GitHub 的机器上执行：

```sh
cd devvm/deploy/openclaw-test
IMAGE=<内部镜像仓库>/<your-repo>/devvm-host:0.2.0-rc.1
docker build --platform linux/amd64 -t "$IMAGE" .
docker push "$IMAGE"
```

构建过程会对 devvm 和 Lima 的下载做 SHA-256 校验，校验不过就构建失败。最后一步会打印 `devvm --version` 和 `limactl --version`。

### 3.3 修改清单并部署

编辑 `devvm-host.yaml`：

1. `image:` 改成上一步推送的地址。
2. `storageClassName:` 改成 openclaw-test 上可用的存储类。默认值 `<内部NAS存储类>` 取自团队 `claudecode-image` 仓库的清单；用 `kubectl get sc` 确认它存在。
3. 镜像仓库需要凭据时，取消 `imagePullSecrets` 的注释。
4. 预检发现只有部分节点有 KVM 时，取消 `nodeSelector` 的注释，固定到这些节点。
5. 按需调整 `resources`：默认每台 VM 用 4 CPU / 8 GiB，limits 8 CPU / 24Gi 够同时跑 1 到 2 台。

然后部署：

```sh
kubectl -n "$NS" apply -f devvm-host.yaml
kubectl -n "$NS" rollout status statefulset/devvm-host
kubectl -n "$NS" logs devvm-host-0
```

日志里应该有：

```text
[devvm-entrypoint] /dev/kvm found (gid 36, group kvmhost); dev added to it
[devvm-entrypoint] devvm 0.2.0-rc.1, limactl version 2.3.0
[devvm-entrypoint] ready: kubectl exec -it <pod> -- devvm-shell
```

出现 `WARNING: /dev/kvm is missing` 说明 Pod 调度到了没有 KVM 的节点，回到第 3.1 节。

### 3.4 验收

```sh
kubectl -n "$NS" exec -it devvm-host-0 -- devvm-shell devvm doctor
```

需要看到：

- `egress-proxy native`：网络围栏可用。
- 没有 `limactl isn't installed`、`qemu-system-x86_64 isn't installed`、`/dev/kvm` 相关的报错。

内核低于 5.12 时会提示 `.git` 保护只能监视，这是预期内的。

然后跑一次冒烟测试：

```sh
kubectl -n "$NS" exec -it devvm-host-0 -- devvm-shell
# 以下在 Pod 里以 dev 执行
mkdir -p ~/projects/hello && cd ~/projects/hello && echo '{}' > package.json
devvm setup --features none --agents none   # 首次：不装 base 附加功能和 agent，最快
devvm --agents none                          # 首次会构建 base 镜像，需要几分钟
# 进入 VM 后提示符以 (devvm) 开头
curl -sI https://github.com | head -1                       # 内建白名单里的站点：通过代理可以访问
curl -sS --noproxy '*' -m 3 https://1.1.1.1 || echo blocked # 绕过代理直连：必须失败
exit
devvm ls
```

## 4. 公司代理与内部镜像源（按需）

如果预检显示节点访问不了外网，需要走 HTTP 代理，就在 PVC 里写 devvm 的配置（`~/.config/devvm/config.toml`，在 Pod 里以 `dev` 编辑）：

```toml
[proxy]
https = "http://proxy.example.com:8080"
http  = "http://proxy.example.com:8080"
no-proxy = "localhost,<内部域名后缀>"

# 有内部 Ubuntu 镜像源时，base 首次构建会优先用它
ubuntu-mirror = "http://<内部镜像源>/ubuntu"
```

代理需要密码时，URL 里只写用户名，比如 `http://alice@proxy:8080`，密码用 `devvm secret set proxy` 保存。公司网络如果会解密 TLS，还要把公司 CA 证书放进 `~/.config/devvm/ca/`。这些配置都在 PVC 上，Pod 重建后仍然有效（`secret` 例外，见第 1 节）。

## 5. 运维

| 场景 | 操作 |
| --- | --- |
| 查看状态 | `kubectl -n "$NS" get pod devvm-host-0 -o wide`；在 Pod 里运行 `devvm ls` 和 `devvm space` |
| 看日志 | Pod：`kubectl -n "$NS" logs devvm-host-0`；devvm 运行日志在 `/xdg/devvm/logs/runs/`；VM 启动问题看 `/xdg/devvm/lima/<vm>/serialv.log` |
| 磁盘满 | 在 Pod 里运行 `devvm space` 查看占用，`devvm gc` 清理；emptyDir 超过 `sizeLimit` 时 Pod 会被驱逐 |
| 升级 devvm | 改 Dockerfile 的 `DEVVM_VERSION` 和 `DEVVM_SHA256`（取自 Release 的 `SHA256SUMS`），重新构建镜像并更新 StatefulSet。Pod 重建会清空 VM，先确认代码都在 PVC 上 |
| 重启 Pod | `kubectl -n "$NS" delete pod devvm-host-0`。VM、镜像、secrets、登录全部丢失，代码保留 |
| 下线 | `kubectl -n "$NS" delete -f devvm-host.yaml`。PVC `devvm-home` 也会一起删除（它在同一个文件里）；要保留代码，先单独备份或把 PVC 那一段从文件里去掉 |

## 6. 已知限制

- **KVM 是硬性前提**：没有 `/dev/kvm` 就无法部署，devvm 不支持纯软件模拟（TCG）。
- **`.git` 保护**：节点内核低于 5.12，或 user namespace 被限制时，只能监视、不能锁定。
- **同时运行的 VM 数**：每个 devvm 宿主（这里是这个 Pod）最多同时运行 17 台 VM，实际先受 Pod 内存限制。
- **Pod 重建即重置**：devvm 的“绝不自动删除项目 VM”这一保证，在 Pod 被重建时不成立，因为 emptyDir 会被清空。
- **网络连通性未验证**：首次构建 base 镜像要从 Ubuntu 下载 cloud image 和软件包。节点出网情况要看第 3.1 节的预检结果。
