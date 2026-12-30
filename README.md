# Oyama Osp

操作系统：162 道单选题，每道都有解析；还有课文、能动手的实验，和要自己写、自己算的习题。

## 运行

    npm install
    npm run dev      开发
    npm run check    核对题目、课文和记录的导出导入
    npm run build    类型检查、核对、打包

打包结果只有一个文件 `dist/index.html`，双击就能打开，不需要服务器。做题记录和学习进度只存在浏览器里，可以在“设置 → 数据”用文件或二维码带到另一台设备；导入只会增加，不会覆盖已有的。

## 目录

- `src/data`：题目和解析，每章一个文件，格式见 `types.ts`
- `src/learn/ch1` 到 `ch12`：课文（`lessons.ts`）、实验（`labs.ts` 和 `labs/`）、习题（`exercises.ts`）、快速分类（`rush.ts`），格式见 `src/learn/types.ts`
- `src/learn/kit`：做实验的零件：甘特图、内存条、关系图、步进播放、滑杆……
- `src/learn/blocks`：课文里的题目和小游戏
- `src/pages`：总览、做题、学习、列表、搜索、设置、导入
- `src/lib/records.ts`：记录的格式、合并和文件；`pack.ts` 把记录压进二维码，`qr.ts` 从画面里读二维码
- `src/components/Rich.tsx`：题目里的表格、甘特图、磁头路线、页框表、地址结构
- `src/motion`：动效
- `src/styles`：设计系统（`oyama-tokens.css`、`app.css`、`motion.css`）和本站自己的样式（`quiz.css`、`learn.css`）
- `scripts/check.ts`：核对答案，并重算 39 道计算题
- `scripts/learn.ts`：核对课文、实验和习题，并跑每一章自己的 `check.ts`
- `scripts/carry.ts`：核对记录导出再导入后一项不少，并试读拍歪、拍糊的二维码
