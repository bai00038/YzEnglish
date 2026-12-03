# go.learnyzenglish.com HTTPS 证书续签记录

2026-12-03 经用户确认完成申请、签发及部署。范围仅限 `yz-english-videos` 的自定义域名 `go.learnyzenglish.com`。

- 新证书名称：`cert-5zkgj`；证书 ID：`28951330-cn-hangzhou`；DigiCert，RSA 2048。
- 新证书到期时间：2027-03-02 23:59:59 UTC。
- 新证书序列号：`047A514967D043218CD4E38ACF4FE154`。
- 原证书 ID：`27587692-cn-hangzhou`；原到期日：2026-12-29。未删除旧证书。
- 申请使用自动 DNS 验证；用户手动提交证书审核、最终部署预览。免费证书零元订单已完成。
- 部署任务：`deploy-task-1796317797526`，只包含一个 OSS 资源：新加坡 / `yz-english-videos` / `go.learnyzenglish.com`。控制台显示 1 个资源部署成功，OSS 证书详情确认绑定新 ID。
- 验收：等待下发后，新建 TLS 连接实际返回上述新序列号及新有效期，证书验证通过；`https://go.learnyzenglish.com/content/manifest.json` 返回 HTTP 200、application/json，解析得到 124 个场景。
- 未修改其他域名、Bucket 配置或证书。证书、私钥和部署凭据不存入 Git。
