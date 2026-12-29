// Reads public GitHub data for the configured user and saves profile/data/github.json.
// Needs GITHUB_TOKEN (any token works: everything read here is public).
import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const dir = path.dirname(fileURLToPath(import.meta.url));
const config = JSON.parse(await fs.readFile(path.join(dir, "config.json"), "utf8"));
const token = process.env.GITHUB_TOKEN || process.env.GH_TOKEN;

if (!token) {
  console.log("No GITHUB_TOKEN set: skipping fetch. The cards will use sample data.");
  process.exit(0);
}

const QUERY = `
query ($login: String!, $cursor: String) {
  user(login: $login) {
    followers { totalCount }
    repositories(first: 100, after: $cursor, ownerAffiliations: OWNER, isFork: false, privacy: PUBLIC) {
      totalCount
      pageInfo { hasNextPage endCursor }
      nodes {
        name
        stargazerCount
        languages(first: 20, orderBy: { field: SIZE, direction: DESC }) {
          edges { size node { name color } }
        }
      }
    }
    contributionsCollection {
      totalCommitContributions
      totalPullRequestContributions
      totalIssueContributions
      restrictedContributionsCount
      contributionCalendar {
        totalContributions
        weeks { contributionDays { date contributionCount } }
      }
    }
  }
}`;

async function gql(variables) {
  const res = await fetch("https://api.github.com/graphql", {
    method: "POST",
    headers: { Authorization: `bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify({ query: QUERY, variables }),
  });
  if (!res.ok) throw new Error(`GitHub API ${res.status}: ${await res.text()}`);
  const json = await res.json();
  if (json.errors) throw new Error(JSON.stringify(json.errors));
  return json.data.user;
}

const exclude = new Set((config.excludeRepos || []).map((r) => r.toLowerCase()));
let cursor = null;
let first = null;
const repos = [];
do {
  const user = await gql({ login: config.username, cursor });
  first ??= user;
  repos.push(...user.repositories.nodes);
  cursor = user.repositories.pageInfo.hasNextPage ? user.repositories.pageInfo.endCursor : null;
} while (cursor);

const languages = {};
let stars = 0;
for (const repo of repos) {
  stars += repo.stargazerCount;
  if (exclude.has(repo.name.toLowerCase())) continue;
  for (const { size, node } of repo.languages.edges) {
    languages[node.name] ??= { name: node.name, color: node.color, size: 0 };
    languages[node.name].size += size;
  }
}

const cc = first.contributionsCollection;
const data = {
  fetchedAt: new Date().toISOString(),
  stats: {
    commits: cc.totalCommitContributions + cc.restrictedContributionsCount,
    pullRequests: cc.totalPullRequestContributions,
    issues: cc.totalIssueContributions,
    stars,
    repos: first.repositories.totalCount,
    followers: first.followers.totalCount,
  },
  languages: Object.values(languages).sort((a, b) => b.size - a.size),
  calendar: {
    total: cc.contributionCalendar.totalContributions,
    days: cc.contributionCalendar.weeks.flatMap((w) => w.contributionDays),
  },
};

await fs.mkdir(path.join(dir, "data"), { recursive: true });
await fs.writeFile(path.join(dir, "data", "github.json"), JSON.stringify(data, null, 2));
console.log(
  `Saved profile/data/github.json: ${data.calendar.total} contributions, ${repos.length} repos, ${data.languages.length} languages.`
);
