import { listSkills } from "@/lib/registry/skills";
import { PageHeading } from "@/components/page-heading";
import { SkillList } from "@/components/skill-list";
export const dynamic = "force-dynamic";
export const metadata = { title: "Skill 注册中心" };
export default async function Page() { return <><PageHeading eyebrow="Skill registry" title="Skill 注册中心" description="查看已注册能力，管理启停、正文、运行参数与版本快照。" /><SkillList skills={await listSkills()} /></>; }
