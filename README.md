# Oyama 刷题

操作系统 162 道单选题，每道都有解析。

## 运行

    npm install
    npm run dev      开发
    npm run check    核对题目
    npm run build    类型检查、核对题目、打包

打包结果只有一个文件 `dist/index.html`，双击就能打开，不需要服务器。做题记录只存在浏览器里。

## 目录

- `src/data`：题目和解析，每章一个文件，格式见 `types.ts`
- `src/pages`：总览、做题、列表、搜索、设置
- `src/components/Rich.tsx`：题目里的表格、甘特图、磁头路线、页框表、地址结构
- `src/motion`：动效
- `src/styles`：设计系统（`oyama-tokens.css`、`app.css`、`motion.css`）和本站自己的样式（`quiz.css`）
- `scripts/check.ts`：核对答案，并重算 39 道计算题
