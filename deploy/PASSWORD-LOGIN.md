# 服务器改为共享密码登录

服务器与本地看板一样，通过团队共享密码访问。不再跳转 Shopify 员工登录；知道密码的人可以查看和导出两店数据。Shopify 应用仍需安装并保留报表、订单和商品只读授权，用于服务器读取数据，不能卸载应用或删除凭据。

密码不会硬编码在源码、前端或 GitHub Variables 中。配置文件只存带随机盐的 scrypt 哈希及会话版本，不存明文。HTTPS、8 小时会话、错误密码限流、退出失效和设置页面禁用仍然保留。新 Cookie 与旧 Shopify Cookie 分离，旧登录会话不能绕过密码。

## 已部署 ECS 的首次迁移

先设置服务器密码，再推送新代码部署。旧 OAuth 版本会忽略新增的密码哈希字段，因此设置这一步不会切断旧版本。新版本若没有有效密码配置，会在部署预检时拒绝发布，不会退回免登录访问。

在 Mac 本机终端，从修改后的项目上传密码设置工具（只传程序，不传密钥或密码）：

```bash
cd /Users/chace/Desktop/WorkSpace/git/tools/channel-desk-local
scp deploy/server/password.py deploy@47.251.7.57:~/channel-desk-password.py
```

在 ECS 的 deploy 终端执行，不加 sudo：

```bash
python3 "$HOME/channel-desk-password.py" \
  --config "$HOME/.config/channel-desk/runtime.config.json"
```

输入两次团队共享密码，输入不会回显。可输入与本地相同的密码，程序不会自动读取或复制本机的私有配置。密码长度为 6–128 位，建议采用独立且足够长的密码。现有网站地址和 Shopify Client ID、Secret 原样保留；配置更新为权限 600。

然后在 Mac 审查改动、测试通过并提交推送 main；已启用 GitHub 自动部署时，等待 Deploy server 成功，否则手动运行该工作流。新版本管理脚本会验证 authMode 为 password，匿名请求仍为 401。HTTPS 代理和 Shopify 应用无需重新安装，不再需要员工 OAuth 回调。

## 验收

打开 https://47.251.7.57/，应看到共享密码输入框。错误密码无法进入；正确密码可查看两店数据、使用筛选和导出；退出后需要重新登录。

```bash
curl --fail --show-error https://47.251.7.57/api/auth/session
```

未登录应返回 authenticated: false、authMode: password、passwordConfigured: true，不返回哈希或应用凭据。旧 /auth/shopify/start 和回调接口不再执行授权跳转。

## 后续更换密码

在 ECS 的 deploy 终端执行：

```bash
cd "$HOME/channel-desk/current"
python3 deploy/server/password.py
python3 deploy/server/manage.py deploy --proxy external --port 5188
```

需重新创建应用容器以加载原子更新后的只读挂载配置；只重启旧容器可能仍读取旧文件。重新部署后旧会话全部失效，HTTPS 代理不需要重启。不要将运行配置加入 Git，也不要通过网页公开修改 Shopify 凭据。

回滚到旧的 Shopify 登录版本时，旧镜像会恢复旧登录机制；运行配置中新加的密码哈希不妨碍旧版本读取应用凭据。

## 镜像版本核验

发布包不再使用 ZIP 默认的 1980 年文件时间戳，避免构建器文件同步缓存误用同大小旧文件。CI 容器检查会核对真实 release.commit。App health/revision check failed 时，若容器健康但 commit 不匹配，不要跳过版本验证；比较发布包、镜像与容器版本后重新构建。
