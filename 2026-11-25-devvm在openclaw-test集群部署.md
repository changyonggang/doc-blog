# devvm 在 openclaw-test 集群部署（会话记录）

日期：2026-11-25

## 需求

在 openclaw-test 集群部署一个 devvm 实例，并生成部署文档和使用说明。

## 结果

- 未能实际部署：开发机没有 kubectl、没有 openclaw-test 的 kubeconfig，也没有 docker 构建镜像。
- 已生成完整部署物料与文档：
  - 物料：`/home/gem/opencode-workspace/devvm/deploy/openclaw-test/`（Dockerfile、entrypoint.sh、devvm-shell.sh、profile-devvm.sh、preflight-pod.yaml、devvm-host.yaml）
  - 部署文档：`/home/gem/opencode-workspace/devvm/docs/2026-11-25-devvm在openclaw-test集群部署文档.md`
  - 使用说明：`/home/gem/opencode-workspace/devvm/docs/2026-11-25-devvm使用说明.md`

## 方案要点

- 一个 privileged Pod 作为 devvm 宿主：Ubuntu 24.04 + QEMU + Lima 2.3.0 + devvm 0.2.0-rc.1，下载均做 SHA-256 校验。
- 节点必须提供 /dev/kvm，先用预检 Pod 确认。
- Lima 拒绝以 root 运行：用户 dev 通过 devvm-shell 进入，entrypoint 把 /dev/kvm 的组加给 dev。
- 项目和配置放在 PVC（/home/dev）；devvm 数据放 emptyDir（/xdg），Pod 重建后清空。

## 已核实

- Release 包的 SHA-256 与 SHA256SUMS 一致；devvm 和 limactl 二进制能正常运行；Lima 包的目录结构符合 `tar -C /usr/local` 的安装方式。
- `devvm doctor` 给出的 Ubuntu QEMU 包名与 Dockerfile 一致。
- 开发机内核 5.10 没有 mount_setattr，`.git` 保护只能监视。
