# 值日小助手

一个以日期为基础的班级值日排班工具。纯 HTML、CSS 和 JavaScript，无需构建、后端、数据库、账号或 API 密钥。访问页面无需登录。

## 功能

- 粘贴导入同学名单，支持换行、逗号和顿号分隔。
- 单个同学自由拖入日期，也可以四人整组拖入日期。
- 自动按名单顺序四人分组，或手动选择四人组成小组。
- 将已排班的同学拖到其他日期；拖动小组标题可移动该次安排中的同组成员。
- 撤销、切换月份、工作日视图、值日次数统计。
- 自动保存到当前浏览器，打印值日表，导出本月 CSV 和完整 JSON 备份。

首次打开使用示例名单。点击“换成我的”即可替换为你们班的名单。

## 部署到 GitHub Pages

1. 在 GitHub 创建一个公开仓库，例如 `duty-planner`。
2. 将本目录里的文件上传到仓库根目录，确保 `index.html` 在根目录，而不是嵌套在“值日小助手源码”子文件夹中。保留 `.nojekyll` 文件。
3. 打开仓库的 **Settings → Pages**。
4. 在 **Build and deployment → Source** 选择 **Deploy from a branch**。
5. 分支选择 **main**（或实际上传文件的分支），文件夹选择 **/(root)**，点击 **Save**。
6. 等待部署完成，Pages 设置页会显示你的网站地址。访问这个网站无需 GitHub 或 ChatGPT 登录。

之后修改并提交这些文件，GitHub Pages 会自动更新网页。

本项目使用相对资源路径，可直接运行在 `https://用户名.github.io/仓库名/` 下。不需要改路径、设置环境变量或运行 npm install。

设置方法参见 [GitHub 官方文档：配置 Pages 发布来源](https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site)。

## 本地使用

可以直接双击 `index.html` 使用。需要本地 HTTP 预览时，可使用任意静态服务器；例如已安装 Python 的电脑运行：

```sh
python -m http.server 8000
```

然后打开 `http://localhost:8000`。

## 文件说明

```text
index.html             页面入口
style.css              页面样式、手机布局和打印样式
core.js                日期、分组、排班和备份校验逻辑
app.js                 拖动交互、名单管理、保存及导出
.nojekyll              GitHub Pages 静态发布配置
tests/core.test.cjs    核心排班逻辑验证（不影响网页使用）
README.md              使用与部署说明
```

安装 Node.js 后，可运行现有的核心逻辑检查，不需要安装依赖：

```sh
node tests/core.test.cjs
```

## 数据保存方式

名单、小组和排班保存在使用者当前浏览器的 `localStorage` 中，不会上传到 GitHub。每位访问者拥有自己浏览器里的排班；本版本不提供多人共享或跨设备自动同步。

清理浏览器、切换设备或从原网址迁移到 GitHub Pages 前，在旧页面通过“导出 → 下载完整备份（JSON）”保存数据，然后在新页面通过“导出 → 恢复备份”导入。网页地址不同，浏览器不会自动迁移原来的排班。

本目录仅包含示例名单，没有你的真实班级名单，也没有 Sites 配置、Git 历史或凭据。
