# openclaw-test 集群连通性复测（会话记录）

日期：2026-11-26

## 背景

上一次测试时，openclaw-test 的 kubeconfig 指向 `https://<内网IP-A>:80`，TCP 连不上。用户更新了 `/home/gem/opencode-workspace/.kube-conf/openclaw-test.yaml` 后要求复测。

## 新 kubeconfig

- API Server：`https://<内网IP-C>:6443`。带 CA 校验，不再 insecure。
- 认证方式：客户端证书，用户 `208757973040578227-1775045589`。
- context：`208757973040578227-ceffcd4dfec4c4ea384dc17e6335ac0b7`。

## 结果：连通正常

- TCP 6443 可达。服务端版本 `v1.34.3-aliyun.1`，阿里云 ACK。
- 37 个节点全部 Ready。规格都是 `ecs.g9i.16xlarge`（64 核 / 256Gi），系统为 Alibaba Cloud Linux 3，内核 `5.10.134-16.1.al8`。所有节点都带 taint `openclaw-pool`。
- 共 28 个命名空间，其中有 `<团队命名空间>`、`kubevirt`、`dind`、`claude-isolation-demo` 等。
- 权限：所有命名空间都能 list pods，能 get nodes。`<团队命名空间>` 和 `default` 两个命名空间都能 create pods。整体可 create pods、statefulsets、pvc。
- 存储类有 `<内部NAS存储类>`、`alicloud-disk-essd`、`<内部云盘存储类>` 等。

## 对 devvm 部署的结论：节点没有 KVM

- 集群里装了 KubeVirt。它的设备插件在全部 37 个节点上报的 `devices.kubevirt.io/kvm` 可分配量都是 0，说明节点上没有 `/dev/kvm`。
- KubeVirt 的配置是 `developerConfiguration.useEmulation: true`，也就是用纯软件模拟（TCG）跑虚拟机。`default/testvm` 就是这样跑起来的。
- devvm 在 Linux 上要求 `/dev/kvm`，不支持 TCG，所以 devvm 在这个集群上目前跑不了。g9i 是普通的虚拟化 ECS 实例，没有开嵌套虚拟化。
- 可选方向：
  1. 请集群管理员加一批开了嵌套虚拟化的节点或神龙裸金属节点。
  2. 改用带 KVM 的物理机或 Mac 来跑 devvm。
  3. 不用 devvm，改用集群里现有的隔离方案（KubeVirt TCG、dind、Kata 等）。

## 其他

- kubectl 客户端 1.37 和服务端 1.34 相差 3 个次版本，超出官方支持范围，常用命令可以正常使用。
- 已把 `.kube-conf/*.yaml` 的权限改成 600。
