import type { ResumeEntry } from './resume';

/*
 * The skill matrix above the islands (the same four groups as SKILLS in
 * public/assets/site.js), and which skills each island uses. Hovering a skill
 * lifts the islands that use it; hovering or opening an island lights its
 * skills. Skills no island uses render dashed. GFS, SmallDB, Kalshi and
 * Georgia Tech (the TA role) follow site.js; Capstone and Delta follow their
 * resume tags.
 */

export const SKILL_GROUPS: { group: string; items: string[] }[] = [
  { group: 'LANGUAGES', items: ['Python', 'C++', 'Java', 'SQL', 'JavaScript', 'Bash'] },
  { group: 'BACKEND & DATA', items: ['REST APIs', 'Async I/O', 'ETL Pipelines', 'PySpark', 'Databricks', 'Airflow', 'Data Modeling'] },
  { group: 'CLOUD & TOOLING', items: ['GCP', 'AWS', 'Terraform', 'Docker', 'Linux', 'CI/CD', 'Git'] },
  { group: 'SYSTEMS & PRACTICE', items: ['LSM-Trees', 'Concurrency', 'Performance Optimization', 'PyTorch', 'TDD', 'Agile'] },
];

export const ENTRY_SKILLS: Record<ResumeEntry['id'], string[]> = {
  capstone: ['Java', 'Python', 'SQL', 'Linux', 'Performance Optimization'],
  delta: ['Python', 'SQL', 'ETL Pipelines', 'Data Modeling'],
  gfs: ['Python', 'SQL', 'GCP', 'Terraform', 'Docker', 'Git', 'ETL Pipelines', 'Agile'],
  smalldb: ['C++', 'LSM-Trees', 'Concurrency', 'Performance Optimization'],
  kalshi: ['Python', 'Async I/O', 'REST APIs', 'ETL Pipelines', 'Databricks', 'Data Modeling'],
  gt: ['SQL', 'Java', 'TDD', 'Data Modeling'],
};

export const USED_SKILLS = new Set(Object.values(ENTRY_SKILLS).flat());

export function entriesUsing(skill: string | null): Set<ResumeEntry['id']> {
  const out = new Set<ResumeEntry['id']>();
  if (!skill) return out;
  for (const [id, list] of Object.entries(ENTRY_SKILLS)) if (list.includes(skill)) out.add(id as ResumeEntry['id']);
  return out;
}
