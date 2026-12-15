# Blog Studio 写作台

公开入口为 [博客写作台](https://jietiddd.github.io/admin/)。静态站点只提供编辑器。未连接仓库时可试写、导入 Markdown、在本机保存草稿和连图导出。清除站点数据前请先备份。请勿在共用设备上保存私密内容。

## 连接文章

编辑历史文章需要单独的私有 Hexo 源码仓库，默认分支 main，仓库根目录含 _config.yml 和 source/_posts。通过「连接 GitHub」选择仓库，使用仅授权该仓库 Contents 读写的短期细粒度令牌。令牌仅保存在当前页面内存中。不要把令牌写进代码或提交到仓库。

「保存草稿」写入本机。「提交发布」会提交文章到私有源码仓库。站点更新需要另行配置 Hexo 构建和部署。媒体上传、删除和移动可以单独产生提交，注意图片可能随部署公开。

## 更新写作台

在本目录使用 Node.js 22 运行 npm ci 和 npm run build。构建使用站点 img 下的头像与横幅，生成 ../admin/index.html。同步提交源码和生成文件。构建不会读取文章。发布前检查生成页面内 seed 的 posts 和 images 都为空。

若从其他仓库全量部署 Hexo，请把生成的 admin/index.html 同步到源项目的 source/admin/index.html，并在 skip_render 中包含 admin/**，确保部署时仍保留 _studio 和已有独立页面。避免将带有文章快照的离线 HTML 发布到本站。
