# 小红本英语 · 南京基础教育与校区分布图谱

零构建、纯静态、遵循 Warm Editorial（暖纸编辑部美学）打造的南京市 11 区 K-12 学校与「小红本英语」22 家校区交互式选址分析及高清出版级展示图谱。

## 快速启动

- **Windows 一键启动**：直接双击目录中的 [`启动图谱.bat`](启动图谱.bat)，自动启动本地服务并在浏览器打开。
- **命令行启动**：
  ```powershell
  python -m http.server 8765
  ```
  浏览器访问 `http://127.0.0.1:8765`。
- **线上部署**：本目录为纯静态站点，可直接拖入 Vercel / Netlify / Cloudflare Pages / GitHub Pages 零配置上线。

## 如何维护门店与学校数据（无需改代码）

项目所有点位数据均以 **UTF-8 BOM 编码的标准 CSV** 保存，可直接用 Excel 或 WPS 双击打开编辑（中文不乱码），保存后刷新网页即刻生效：

- **门店表**：`data/stores.csv`（新增第 23 家分店、微调经纬度 `lng`/`lat`、补充联系电话 `phone` 或地址）
- **学校表**：`data/schools.csv`（增补新建校或调整学段 `stage`：`primary` 小学 / `middle` 初中 / `high` 高中 / `nine_year` 九年一贯制 / `complete_middle` 完全中学 / `twelve_year` 十二年一贯制）
- **品牌与标题配置**：`data/config.json`

## 快捷键

- `/`：立即聚焦搜索框（支持上下方向键与回车飞跃定位）
- `D`：一键切换暖纸浅色 / 暗室深色模式
- `Esc`：退出测距 / 模拟选址 / 关闭详情或导出弹窗
