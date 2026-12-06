# RRU Radar 在 Codex 云环境中运行

本包包含网站源码、采集器和 SQLite 适配层。原站地址和当前版本见 .openai/hosting.json 与本次迁移任务。构建需要 Node.js 22.13 或更新版本，无 npm 依赖。

```sh
node --test tests/*.test.mjs
node scripts/build-worker.mjs
node deploy/server.mjs import var/sites-events.json
RRU_RADAR_BIND=0.0.0.0 RRU_RADAR_PORT=3000 node deploy/server.mjs
```

在已配置为仅所有者可用的 Codex Cloud HTTP Preview 上运行最后一条命令。若环境分配了其他端口，使用该端口。普通运行默认只监听 127.0.0.1:4879。数据库默认位于 var/rru-radar.sqlite，可用 RRU_RADAR_DB 指定持久路径。

打开 #products 可以核查近三年列表。GET /api/events 返回导入后的事件与各信源状态。需要手动刷新时，可在环境内运行：

```sh
curl -fsS -H 'Content-Type: application/json' -d '{}' http://127.0.0.1:3000/api/refresh
```

种子文件来自现有私有站点的可见动态接口，包含 2026-12-04 导出的 26 条动态和 7 个信源状态。接口未携带每条记录最初入库时间，导入时使用对应信源的最近成功时间。浏览器本地保存的关注和对比数据按网站域名管理。

从此次源码包启动云端开发。跨会话保存后续改动时，请使用授权的持久代码仓库或重新打包导出。当前 Sites 私有生产入口和定时更新继续提供长期访问。
