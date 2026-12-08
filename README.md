# 续簿 Xubu

自托管的订阅与续费账本。记下每个订阅的金额、周期和下次到期日，续簿会告诉你下一笔什么时候扣、这个月还要付多少，并在到期前通过 Telegram 提醒你。

![续簿首页](docs/screenshot.png)

## 功能

- **订阅管理**：周期订阅、试用、一次性、买断四种类型；手动续费或自动扣款；准备取消、暂停、归档、结束日期。
- **首页重点**：每月固定支出（按币种或折合任一币种）、下一笔倒计时、接下来要付的几笔按紧急程度标色、整月到期日历。
- **支出统计**：未来 12 个月预计支出、实际支出（按记录续费时填的实付金额）、按分类 / 银行卡 / 付款方式的构成、按币种的月预算。
- **银行卡包**：卡组织卡面和一百多张银行官网卡面可选，也能上传自己的卡面；记录尾号、币种、有效期，卡片到期前提醒换卡。
- **Telegram 提醒**：到期前提醒（默认提前 7 天、1 天和当天），在 Telegram 里直接标记已续费或延后提醒；只回复你本人的私聊。
- **数据**：CSV 导入导出、日历 .ics 导出、完整 JSON 备份与恢复、每日自动备份。
- **登录**：密码登录，配置 https 地址后可用通行密钥（Passkey）。
- 3,500 多个服务品牌图标，输入名称自动推荐；跟随系统的浅色 / 深色主题；手机和电脑都能用。

<img src="docs/screenshot-mobile.png" alt="手机界面" width="300">

## 快速开始（Docker Compose）

需要 Docker 和 Docker Compose v2。

```sh
mkdir xubu && cd xubu
curl -fsSLO https://github.com/shui1iao/Xubu/releases/latest/download/docker-compose.yml
curl -fsSL -o .env https://github.com/shui1iao/Xubu/releases/latest/download/env.example
chmod 600 .env
```

编辑 `.env`，至少填写 `ADMIN_PASSWORD`，然后启动：

```sh
docker compose up -d
```

浏览器打开 <http://127.0.0.1:8080>，用刚才的密码登录。

> 默认只在本机 `127.0.0.1` 上开放。部署在远程服务器上时，建议通过下文的反向代理加 https 访问，或用 SSH 端口转发：`ssh -L 8080:127.0.0.1:8080 你的服务器`。

镜像同时提供 `linux/amd64` 和 `linux/arm64`：`ghcr.io/shui1iao/xubu`。

## 通过域名访问

1. 在 `.env` 里设置站点地址，例如 `PUBLIC_URL=https://bill.example.com`，然后 `docker compose up -d`。
2. 用反向代理把这个域名转到 `127.0.0.1:8080`，并传递 `Host` 和 `X-Forwarded-Proto`。

Caddy（自动申请证书，默认就会传递这两个头）：

```caddyfile
bill.example.com {
	reverse_proxy 127.0.0.1:8080
}
```

Nginx：

```nginx
location / {
    proxy_pass http://127.0.0.1:8080;
    proxy_set_header Host $host;
    proxy_set_header X-Forwarded-Proto $scheme;
}
```

为了防止 DNS 重绑定，续簿只回应 `PUBLIC_URL` 里的地址（没有设置时只回应 `127.0.0.1` / `localhost`）。只在局域网里用、不想配域名时，可以设置 `BIND_ADDRESS=0.0.0.0` 和 `PUBLIC_URL=http://192.168.1.5:8080`（换成服务器的局域网地址）。通行密钥只能在 https 地址下使用。

## Telegram 提醒

1. 在 Telegram 找 [@BotFather](https://t.me/BotFather) 新建一个专用机器人，拿到令牌（Bot Token）。
2. 找 [@userinfobot](https://t.me/userinfobot) 查到你自己的数字 ID。
3. 打开续簿的「提醒与数据」页，填入机主 ID 和令牌，点「启用提醒」。
4. 在 Telegram 里给你的机器人发一条 `/start`（Telegram 不允许机器人主动发起第一次对话）。

之后每天北京时间 09:00 检查到期项目并提醒。`/upcoming` 可列出未来 7 天要付的项目。机器人只回应你本人的私聊；同一个令牌不要再交给其他程序使用。设置了 `PUBLIC_URL` 时，提醒消息里会带打开对应订阅的链接。

## 升级

```sh
docker compose pull
docker compose up -d
```

数据都在名为 `ledger` 的 Docker 数据卷里（`/app/data`），升级和重建容器不会丢；不要删除这个卷。

## 备份与迁移

- 「提醒与数据」页可以下载完整 JSON 备份，也可以从备份恢复（会替换全部数据，恢复前会先自动下载当前数据）。
- 自动备份默认每天北京时间 03:00 保存一份到数据卷内，默认保留 14 份，可在同一页修改。
- 备份不包含 Telegram 令牌和通行密钥。

## 自定义银行卡面

卡面选择器以 `static/assets/banks/catalog.json` 为准。想加入自己的卡面图片又不想改代码，可以把一份完整的 `catalog.json`（在原有条目后追加你的条目，`key` 以 `bank-` 开头）和对应的 `<key>.webp` 挂载进容器：

```yaml
services:
  web:
    volumes:
      - ledger:/app/data
      - ./banks/catalog.json:/app/static/assets/banks/catalog.json:ro
      - ./banks/bank-my-card.webp:/app/static/assets/banks/bank-my-card.webp:ro
```

`web` 和 `worker` 都要挂载同一份 `catalog.json`。也可以直接在卡片编辑里上传自定义卡面，不需要挂载。

## 从源码运行

```sh
docker build -t xubu:local .
XUBU_IMAGE=xubu:local docker compose up -d
```

不用 Docker 时：Python 3.10+，`pip install Pillow webauthn`，在项目根目录分别运行 `python3 server.py` 和 `python3 worker.py`（环境变量需要自己设置；默认数据库在 `data/renewals.sqlite`，网页监听 `127.0.0.1:8080`）。

运行测试：

```sh
pip install Pillow webauthn
python -m unittest discover -s tests -t .
```

## 说明

- 续簿只是记账和提醒工具，不连接任何服务商的账单或支付接口，“自动扣款”项目到期后只是按周期推算下一期，不代表真的扣款成功。
- 月均支出是按订阅周期折算的估计；折合其他币种使用欧洲央行参考汇率（Frankfurter），只用于显示，原始金额不变。

## 许可

源代码使用 [MIT 许可](LICENSE)。品牌图标、卡组织标志和银行卡面图片有各自的权利声明，不在 MIT 许可范围内，详见 [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md)。所有品牌和商标归各自权利人所有，本项目与它们没有任何关联。
