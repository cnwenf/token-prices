# 模型价签

比较同一大模型在原厂、中国区平台和海外平台的公开 API 费率。输入、输出、缓存命中与缓存写入按每百万 Token 展示，可用人民币或美元查看，也可按实际用量估算。

界面支持简体中文、繁體中文和 English，默认按照浏览器语言的优先顺序选择。没有匹配时显示英文，也可以在页头手动切换或恢复自动。

- 公网网站 · https://cnwenf.github.io/token-prices/
- 定时任务 · 每天北京时间 04:17 由 GitHub Actions 拉取价格、保存快照、发布到 GitHub Pages，并确认公网文件与当次生成的快照一致。也可手动运行 **Refresh prices and publish**。
- 报价来源 · [Models.dev](https://models.dev/) 提供美元价格目录。[DeepSeek 官方中文价目表](https://api-docs.deepseek.com/zh-cn/quick_start/pricing) 提供人民币峰谷费率。[Frankfurter](https://frankfurter.dev/) 提供 USD/CNY 参考汇率。每条报价附厂商入口、来源和最后获取时间。
- 数据更新 · 主目录拉取或校验失败时继续提供已发布快照。官方补充来源或汇率临时失败时沿用上次成功数据。来源未更新或快照超过 36 小时，首页会显示提示，并链接到更新记录。
- 模型顺序 · 每次运行拉取 OpenRouter 周榜和当前模型目录，把周榜中有报价的模型放在前面。各模型组采用最靠前的对应条目。其余厂商报价也随主目录更新。榜单日期和授权信息随 Git 快照保存。[OpenRouter 榜单与授权](https://openrouter.ai/rankings)
- 比价口径 · 只归并来源明确标为同一模型的报价，区分已知模型版本和厂商端点。默认隐藏免费及 Spot、Flex 等特殊端点。合计采用基础费率，单次请求的长上下文门槛、地区、峰谷时段等条件请看报价详情。
- 设计指引 · [Unslop by Damir Sokolovsky](https://github.com/heydamir/unslop)，CC BY 4.0。界面采用 Unslop 的 Graphite 深色配色、自托管的 Geist 和 Noto Sans SC/TC，以及 Lucide 图标。

## 本地运行

```sh
python3 -m http.server 8377 --directory public
```

访问 http://localhost:8377。

```sh
python3 scripts/update.py
node --test tests/*.test.mjs
python3 -m unittest discover -s tests
```

厂商目录和官方入口维护在 `scripts/providers.json`。数据采集只访问公共目录和文档，无需 API Key。
