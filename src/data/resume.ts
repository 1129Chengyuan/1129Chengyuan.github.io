/*
 * The resume, in reading order: experience (newest first), projects,
 * education. Each entry drives one card in the left column and one island in
 * the right. Wrap key numbers in **double asterisks** to bold them.
 */

export type Section = 'experience' | 'projects' | 'education';

export const SECTION_LABEL: Record<Section, string> = {
  experience: 'Industry Experience',
  projects: 'Selected Projects',
  education: 'Education',
};

/** Short labels for the jump bar's groups. */
export const SECTION_SHORT: Record<Section, string> = {
  experience: 'Experience',
  projects: 'Projects',
  education: 'Education',
};

export interface ResumeLink {
  label: string;
  href: string;
}

export interface ResumeEntry {
  id: 'capstone' | 'delta' | 'gfs' | 'smalldb' | 'kalshi' | 'pokemon' | 'gt';
  section: Section;
  /** Jump-bar label. */
  short: string;
  title: string;
  role: string;
  dates: string;
  place?: string;
  tags: string[];
  bullets: string[];
  links?: ResumeLink[];
  /** Accepted but not started. */
  isUpcoming?: boolean;
  /** Caption under the 3D island ("FIG. 0n — …"). */
  island: string;
  /** Hero chapter index: short name and one-line descriptor. */
  label: string;
  blurb: string;
  /** The strongest numbers, pulled out above the bullets. */
  metrics?: { value: string; label: string }[];
  /** For roles not started yet: what the work will focus on, instead of metrics. */
  focus?: string;
}

export const PROFILE = {
  name: 'Cheng-Yuan Li',
  subtitle: 'Backend systems, storage engines & data pipelines.',
  mark: 'Cheng-Yuan Li — Portfolio 2026',
  footer: '© 2026 Cheng-Yuan Li · Atlanta, GA',
  links: [
    { label: 'GitHub', href: 'https://github.com/1129Chengyuan' },
    { label: 'LinkedIn', href: 'https://www.linkedin.com/in/cheng-yuan-li/' },
    { label: 'Email', href: 'mailto:cli895@gatech.edu' },
  ],
  resumePdf: './assets/resume.pdf',
  more: [
    { label: 'Case studies', href: './projects/index.html' },
    { label: 'About', href: './about.html' },
  ],
};

export const RESUME: ResumeEntry[] = [
  {
    id: 'capstone',
    section: 'experience',
    short: 'Capstone',
    title: 'Capstone Investment Advisors',
    role: 'Software Engineer Intern · Execution Technology',
    dates: 'Jun 2027 – Aug 2027',
    place: 'New York, NY',
    tags: ['Java', 'Python', 'SQL', 'Linux', 'OMS / EMS'],
    bullets: [
      'Will support low-latency order and execution management systems (OMS / EMS) and third-party electronic trading platforms.',
      'Will build tooling for systematic trading, pre- and post-trade analytics, and automated delta hedging.',
    ],
    isUpcoming: true,
    island: '7 World Trade Center',
    label: 'Capstone Investment Advisors',
    blurb: 'SWE Intern · Summer 2027',
    focus: 'OMS / EMS · Low-Latency Execution · Systematic Trading',
  },
  {
    id: 'delta',
    section: 'experience',
    short: 'Delta',
    title: 'Delta Air Lines',
    role: 'Software Engineer Intern / Co-Op · Ops Planning & Performance (Data & AI Enablement)',
    dates: 'Jan 2027 – May 2027',
    place: 'Atlanta, GA',
    tags: ['Python', 'SQL', 'ETL/ELT', 'Cloud', 'Data & AI'],
    bullets: [
      'Will design reliable data foundations for Operations Planning & Performance.',
      'Will build Python and SQL ETL/ELT pipelines that power analytics and AI tooling.',
      'Supports performance planning across aircraft, airports, crew, and schedules.',
    ],
    isUpcoming: true,
    island: 'Delta airfield & control tower',
    label: 'Delta Air Lines',
    blurb: 'SWE Intern · Spring 2027',
    focus: 'Ops Planning & Performance · ETL / ELT · Data & AI Enablement',
  },
  {
    id: 'gfs',
    section: 'experience',
    short: 'GFS',
    title: 'Gordon Food Service',
    role: 'Data Engineer Intern',
    dates: 'May 2026 – Aug 2026',
    place: 'Atlanta, GA',
    tags: ['GCP', 'BigQuery', 'Python', 'Terraform', 'Cloud Scheduler'],
    bullets: [
      'Built an automated BigQuery compute optimizer that moves each table to its cheaper billing mode, reducing annual spend by **$50,000+**.',
      'Migrated a weekly full-refresh table to incremental hash-based merges, cutting data scanned from **7 TB → 150 GB** (**97.8%** reduction) and eliminating timeouts.',
      'Built an asynchronous pipeline that processes **3 TB** of job logs across **4,000+ jobs**, with automated retries and error monitoring.',
    ],
    links: [{ label: 'Case study: BigQuery Cost Optimizer', href: './projects/dataform-slots.html' }],
    island: 'GFS logistics & cloud depot',
    label: 'Gordon Food Service',
    blurb: 'Data Engineer Intern · Summer 2026',
    metrics: [
      { value: '$50K+', label: 'annual spend reduced' },
      { value: '97.8%', label: 'less data scanned' },
    ],
  },
  {
    id: 'smalldb',
    section: 'projects',
    short: 'SmallDB',
    title: 'SmallDB',
    role: 'C++ LSM-Tree Key-Value Database',
    dates: 'Aug 2025 – Present',
    tags: ['C++20', 'LSM-Tree', 'WAL', 'Bloom Filters', 'Block Cache'],
    bullets: [
      'Persistent key-value store modeled after RocksDB, with durable on-disk storage and **< 30 ms** crash recovery.',
      '**89x** faster reads (**15,515 reads/sec**) from Bloom filters, sparse indexes, and a block cache; **52,874 writes/sec**.',
    ],
    links: [
      { label: 'Read case study', href: './projects/smalldb.html' },
      { label: 'Source on GitHub', href: 'https://github.com/1129Chengyuan/SmallDB' },
    ],
    island: 'SmallDB LSM-tree vault',
    label: 'SmallDB',
    blurb: 'C++20 LSM-Tree Storage Engine',
    metrics: [
      { value: '52,874', label: 'writes / sec' },
      { value: '18.9µs', label: 'write latency' },
    ],
  },
  {
    id: 'kalshi',
    section: 'projects',
    short: 'Kalshi',
    title: 'Prediction Market ETL & Lakehouse',
    role: 'Python & Databricks',
    dates: 'Aug 2026 – Present',
    tags: ['Python', 'Databricks', 'Delta Lake', 'AsyncIO', 'JSONL'],
    bullets: [
      'Polls **175K+** active Kalshi markets, capturing **1M+ trades/day** within a **20 req/s** rate limit.',
      '**Zero** duplicate or lost trades via atomic checkpoint markers, verified under simulated process kills.',
    ],
    links: [{ label: 'Read case study', href: './projects/predictmarket.html' }],
    island: 'Kalshi data lakehouse',
    label: 'Kalshi Data Lakehouse',
    blurb: 'Async ETL & Live Pipeline',
    metrics: [
      { value: '1M+', label: 'trades / day' },
      { value: '175K+', label: 'active markets' },
    ],
  },
  {
    id: 'pokemon',
    section: 'projects',
    short: 'Pokémon',
    title: 'Pokémon Kanto Run',
    role: 'Browser Game · JavaScript',
    dates: 'Oct 2026',
    tags: ['JavaScript', 'Canvas', 'GitHub Pages'],
    bullets: [
      'A roguelite through the first stretch of Pokémon FireRed, from Oak’s Lab to Brock: pick a starter, then a path across real routes, trainers, and towns.',
      '**Real-time** battles on Gen 2 rules: moves run on cooldowns instead of PP, and attacks travel across the arena, so they can be dodged.',
      'FireRed’s maps and battle interface are decoded in the browser from the raw files of the pret/pokefirered decompilation.',
    ],
    links: [
      { label: 'Read case study', href: './projects/pokemon-run.html' },
      { label: 'Play the game', href: 'https://1129chengyuan.github.io/pokemon-battle-royale/run.html' },
    ],
    island: 'Grassy route with a capture ball',
    label: 'Pokémon Kanto Run',
    blurb: 'Browser Roguelite · JavaScript',
  },
  {
    id: 'gt',
    section: 'education',
    short: 'Georgia Tech',
    title: 'Georgia Institute of Technology',
    role: 'B.S. Computer Science · Teaching Assistant',
    dates: 'Aug 2024 – May 2028 (expected)',
    place: 'Atlanta, GA',
    tags: [
      'Data Structures & Algorithms',
      'Database Systems',
      'Object-Oriented Programming',
      'Machine Learning',
      'Modeling & Simulation',
      'Probability & Statistics',
    ],
    bullets: [
      '**4.0 / 4.0 GPA**, Faculty Honors. Threads: Information Internetworks + Modeling & Simulation.',
      'CS 4400 (Database Systems) TA for **450+ students**: schema design, SQL, indexing (B+ trees, hash indexes), query optimization, and transaction isolation.',
      'Built an automated view grader for CS 4400 that saves **40–75 hrs/assignment** of manual grading.',
      'CS 1331 (Intro to OOP) TA: lead weekly labs for **220+ undergraduates** on object-oriented design, code review, and test-driven development with JUnit.',
    ],
    island: 'Georgia Tech quad & clocktower',
    label: 'Georgia Tech',
    blurb: 'BS Computer Science · 4.0 GPA',
    metrics: [
      { value: '4.0 / 4.0', label: 'GPA' },
      { value: '450+', label: 'CS 4400 students' },
    ],
  },
];
