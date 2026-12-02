# ECS 推送 main 后自动部署

适用于已经部署成功的 Channel Desk：公网地址 https://47.251.7.57，服务器账号 deploy，应用本机端口 5188，HTTPS 由独立的 channel-desk-ip-proxy 容器提供。只配置一次 GitHub Actions 后，后续推送 main 即可自动测试、打包并发布；不需要再手动登录服务器更新。

该流程会用 GitHub 托管 Runner 构建无密钥的发布包，经 SSH 传到服务器，在服务器构建运行镜像并调用现有 manage.py。Shopify Secret 继续留在 /home/deploy/.config/channel-desk/runtime.config.json，不上传 GitHub、不进入镜像。新发布单独保存目录，旧镜像和目录保留供回滚。服务器重启应用会使现有登录会话失效。

首次迁移到密码登录版本前，请先按 [PASSWORD-LOGIN.md](PASSWORD-LOGIN.md) 设置服务器密码哈希，再推送触发部署。Shopify Secret 继续用于数据读取，访问者不再使用 Shopify 账号登录。

## 先确认 SSH 网络可达

GitHub 托管 Runner 必须能连接 ECS 的 SSH 端口。如果 ECS 安全组的 22 只允许你公司的出口 IP，GitHub Actions 将无法连接。托管 Runner 的出口 IP 不是固定值，不能把你电脑的 IP 当作 Runner IP。

生产环境可使用具备固定出口的 Runner，并仅允许该出口访问 SSH；也可由运维提供安全网络连接。本工作流默认 runs-on: ubuntu-latest，若选择其他 Runner，需要替换 deploy job 的 runs-on。不要为了排查直接关闭防火墙或跳过 SSH 主机校验。网络未打通前保持 SERVER_AUTO_DEPLOY 为 false。

## 创建 GitHub 到 ECS 的专用 SSH 密钥

这是“GitHub 连接 ECS”的新密钥，与服务器读取 GitHub 仓库的 channel_desk_deploy 不同。不要复用服务器的仓库读取密钥。

在自己的 Mac 终端执行：

```bash
mkdir -p "$HOME/.ssh"
chmod 700 "$HOME/.ssh"
if [ -e "$HOME/.ssh/channel_desk_actions" ]; then
  echo '专用密钥已存在，请复用，不要覆盖。'
else
  ssh-keygen -t ed25519 -C 'channel-desk-github-actions' \
    -f "$HOME/.ssh/channel_desk_actions" -N ''
fi
chmod 600 "$HOME/.ssh/channel_desk_actions"
scp "$HOME/.ssh/channel_desk_actions.pub" \
  deploy@47.251.7.57:~/channel-desk-actions.pub
```

这把自动化私钥没有口令，需保存在可信电脑和 GitHub Actions Secret 中，不能发到聊天或提交仓库。scp 的服务器登录仍使用你原来的 SSH 登录方式。

在 ECS 的 deploy 终端执行，将新公钥添加到授权列表，不覆盖原有登录密钥：

```bash
(
  set -eu
  test "$(whoami)" = deploy
  mkdir -p "$HOME/.ssh"
  chmod 700 "$HOME/.ssh"
  touch "$HOME/.ssh/authorized_keys"
  chmod 600 "$HOME/.ssh/authorized_keys"
  task_public_key=$(cat "$HOME/channel-desk-actions.pub")
  case "$task_public_key" in
    'ssh-ed25519 '*) ;;
    *) echo '不是预期的 SSH 公钥，请停止。'; exit 1 ;;
  esac
  if ! grep -qF "$task_public_key" "$HOME/.ssh/authorized_keys"; then
    printf '\nrestrict %s\n' "$task_public_key" >> "$HOME/.ssh/authorized_keys"
  fi
)
```

restrict 禁止此密钥使用端口转发和交互 PTY，仍允许发布所需的非交互命令。部署账号能运行 Docker，因此这把密钥仍属于高权限凭据；仓库写入者能修改部署代码，必须是可信成员。

回到 Mac 测试该新密钥：

```bash
ssh -i "$HOME/.ssh/channel_desk_actions" \
  -o IdentitiesOnly=yes -o BatchMode=yes \
  deploy@47.251.7.57 \
  'whoami; docker info --format "{{.ServerVersion}}"; command -v unzip'
```

应输出 deploy、Docker 版本以及 unzip 路径。若没有 unzip，在服务器安装：sudo dnf install -y unzip。GitHub 自动发布传输 ZIP，不依赖服务器的 GitHub 仓库读取密钥。

## 配置 GitHub Actions Secrets

打开仓库 Settings → Secrets and variables → Actions → Secrets → New repository secret。

依次添加：

- SERVER_HOST：47.251.7.57。
- SERVER_USER：deploy。
- SERVER_SSH_KEY：刚生成的 channel_desk_actions 私钥完整内容，包含开头、结尾和所有换行。
- SERVER_KNOWN_HOSTS：从可信服务器终端取得的 SSH 主机公钥行。

Mac 复制私钥到剪贴板后，直接粘贴到 SERVER_SSH_KEY，不在终端打印：

```bash
pbcopy < "$HOME/.ssh/channel_desk_actions"
```

在已经可信连接的 ECS 终端取得主机公钥行；这是公钥，可以复制到 SERVER_KNOWN_HOSTS：

```bash
sudo awk '{print "47.251.7.57 " $1 " " $2}' \
  /etc/ssh/ssh_host_ed25519_key.pub
```

以上使用默认 SSH 22。使用非 22 端口时，SERVER_KNOWN_HOSTS 的主机部分改为 [47.251.7.57]:端口，并同步 SERVER_SSH_PORT。不要把未经核验的远程 ssh-keyscan 输出直接当作可信主机。

## 配置 GitHub Actions Variables

同一页面切换 Variables → New repository variable，填写：

- SERVER_DEPLOY_ROOT：/home/deploy/channel-desk。
- SERVER_CONFIG_FILE：/home/deploy/.config/channel-desk/runtime.config.json。
- SERVER_PROXY_MODE：external。必须使用此外部代理模式，避免启动仓库内置 Caddy 与现有代理争用端口。
- SERVER_APP_PORT：5188。
- SERVER_SSH_PORT：22，若实际 SSH 端口不同则填写真实值。
- SERVER_AUTO_DEPLOY：先填 false，手动发布验收成功后再改 true。

不要把 Shopify Client Secret 放到这些 Variables 或 Actions Secrets 中。自动发布只需要 SSH 凭据，运行时 Shopify 配置已在服务器。

## 首次验收并开启自动发布

先在本机审阅并提交本次工作流和文档修改；执行 npm run check，检查通过再推送 main。不要用 git add . 混入私有文件。

在 GitHub 仓库 Actions → Deploy server → Run workflow：工作流分支选择 main，release_ref 填 main，勾选 confirm_production 后运行。两个 job 都成功后，确认网站能登录并读取真实双店数据。

验收成功后，将 Repository Variable SERVER_AUTO_DEPLOY 改成 true。以后 git push origin main 会自动执行：

1. 固定本次 push 的精确提交，检查它属于 main 历史。
2. 安装锁定依赖，运行测试、类型检查、构建和打包，再进行容器 smoke 检查。
3. 校验发布包哈希、commit 和无未提交改动标记。
4. 使用固定 SSH 主机公钥连接 ECS，上传无密钥的 ZIP 到独立目录。
5. 用现有运行配置构建镜像、切换应用，检查本机与公开 HTTPS 健康、版本以及匿名报表 401。
6. 成功后更新 /home/deploy/channel-desk/current；不修改独立的 HTTPS 代理，密码哈希与 Shopify 数据凭据继续从服务器配置读取。

无需为每次更新更改版本号；/api/health 的 release.commit 可确认实际部署提交。PR、其他分支以及单独推送标签不会触发此服务器自动发布。运行中的发布不会被新 push 取消；并发发布串行，排队时 GitHub 可能只保留最新待发布任务。

自动化启用后，不要同时在服务器手动更新；需要手动处理时，先关闭 SERVER_AUTO_DEPLOY，并等进行中的 Deploy server 工作流结束。

## 失败与回滚

测试或构建失败不会进入部署 job。服务器部署失败时可能已经替换容器，工作流会失败，但不会自动回滚。不要仅凭 current 链接判断运行版本；查看 manage.py status。

先将 SERVER_AUTO_DEPLOY 改为 false，等待正在运行的发布结束，再在 ECS 的 deploy 终端执行：

```bash
cd "$HOME/channel-desk/current"
python3 deploy/server/manage.py status
python3 deploy/server/manage.py rollback
python3 deploy/server/manage.py status
curl --fail --show-error https://47.251.7.57/api/health
```

自动部署首次运行也会沿用同一个 deploy 账号的既有管理状态，可回滚到之前手动部署的健康镜像；必须保留对应目录、镜像和 ~/.local/state/channel-desk。首次部署没有健康前一版时无法回滚。实际版本以 status 和健康接口为准，回滚不自动修改 current 链接。

常见问题：Permission denied (publickey) 检查 SERVER_SSH_KEY 与 authorized_keys 是否成对；SSH 超时检查 Runner 到 ECS 的安全组/网络；主机密钥不匹配应核实是否重装了 ECS，不能关闭 StrictHostKeyChecking；端口冲突检查 SERVER_PROXY_MODE 是否为 external。

官方参考：[GitHub 部署配置](https://docs.github.com/en/actions/how-tos/deploy/configure-and-manage-deployments)、[Actions 安全说明](https://docs.github.com/en/actions/reference/security/secure-use)。
