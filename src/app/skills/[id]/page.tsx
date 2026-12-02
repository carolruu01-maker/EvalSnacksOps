import { notFound } from "next/navigation";
import Link from "next/link";
import { getSkill, hashSkill, listSkillVersions } from "@/lib/registry/skills";
import { listTools } from "@/lib/registry/tools";
import { RegistryError } from "@/lib/registry/errors";
import { PageHeading } from "@/components/page-heading";
import { SkillEditor } from "@/components/skill-editor";
import { Button } from "@/components/ui/button";
export const dynamic = "force-dynamic";
export const metadata = { title: "编辑 Skill" };
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const [skill, versions, tools] = await Promise.all([getSkill(id), listSkillVersions(id), listTools()]).catch((e) => { if (e instanceof RegistryError && e.status === 404) notFound(); throw e; });
    return <><PageHeading eyebrow="Skill editor" title={skill.name} description={skill.id} action={<Button asChild variant="outline"><Link href="/skills">返回列表</Link></Button>} /><SkillEditor initial={{ ...skill, hash: hashSkill(skill) }} versions={versions} tools={tools} /></>;
}
