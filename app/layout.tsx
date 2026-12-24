import "./globals.css";
export const metadata = {
  title: "列国纪事｜粉丝大陆管理平台",
  description: "粉丝大陆国家资料、地图与历史档案管理平台"
};
export default function RootLayout({ children }: { children: React.ReactNode }) {
  return <html lang="zh-CN"><body>{children}</body></html>;
}