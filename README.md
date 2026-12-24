# 列国纪事 1.0（完整网站项目）

这是一个 Next.js + Supabase 的粉丝大陆管理平台项目。包含：
- 世界总览仪表盘
- 国家档案管理（管理员增删改，访客只读）
- 地图底图上传与国家区域多边形绘制
- 财政经济汇总
- 人口统计基础视图
- 历史事件时间线
- 管理员邮箱密码登录
- JSON 数据备份导出
- Supabase PostgreSQL + Row Level Security 权限策略

## 重要说明
这是完整项目源码和数据库初始化脚本，不是已经替你部署好的公网网址。要让其他玩家通过互联网访问同一份数据，需要你创建 Supabase 项目并部署 Next.js。不能把 Supabase service_role 密钥放进前端。

## 本地启动
1. 安装 Node.js 20 或更新版本。
2. 解压项目，在项目目录执行 `npm install`。
3. 复制 `.env.example` 为 `.env.local`，填入 Supabase Project URL 和 anon/public key。
4. 在 Supabase SQL Editor 执行 `supabase/schema.sql`。
5. 在 Supabase Authentication 中创建你的管理员用户（邮箱/密码）。
6. 在 SQL Editor 执行下面语句，将你的用户 UUID 设为管理员：

   `insert into public.profiles (id, role) values ('你的用户UUID', 'admin') on conflict (id) do update set role='admin';`

7. 执行 `npm run dev`，打开 `http://localhost:3000`。

## 部署到 Vercel
1. 将项目上传到你自己的 GitHub 仓库。
2. 在 Vercel 导入该仓库。
3. 在 Vercel Project Settings → Environment Variables 设置：
   - `NEXT_PUBLIC_SUPABASE_URL`
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY`
4. 部署。部署后所有访客可浏览；只有 profiles.role 为 admin 的用户可编辑。

## 当前版本边界
- 军事、外交模块已在导航预留，数据库扩展表和完整编辑界面尚未实现。
- 地图区域采用 SVG 画布上的手动多边形描绘；支持上传图片底图。它不是 GIS 地理坐标地图。
- 国家资料目前包括名称、首都、政体、元首、人口、面积、GDP、国库、收入、支出、语言、国旗和简介。
- 人口社会的增长率、城市化、教育等细项，以及军队编制、外交条约等详细表结构，需要按你的游戏规则继续扩展。
- 该版本不自动模拟或修改国家数值，符合管理员手动编辑原则。
