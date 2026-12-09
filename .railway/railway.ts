import { defineRailway, github, project, service } from "railway/iac";
// This repository manages only its own resources in the environment. Other
// repositories export their own partial name.
// See https://docs.railway.com/infrastructure-as-code#multi-repo-projects
export const partial = "druk-api";
export default defineRailway(() => {
  const _drukapi = service("@druk/api", {
    source: github("Norbu-d/Druk_Booking_Personal_Project", { branch: "main", checkSuites: false }),
    build: { buildCommand: "pnpm --filter @druk/api build", buildEnvironment: "V3", builder: "DOCKERFILE", dockerfilePath: "apps/api/Dockerfile", watchPatterns: ["/apps/api/**", "/packages/**", "/pnpm-lock.yaml", "/.railway/**"] },
    start: "node dist/main.js",
    healthcheck: "/api/v1/health",
    healthcheckTimeout: 60,
    preDeploy: "npx --no-install prisma migrate deploy",
    replicas: { "iad": 1 },
    deploy: { restartPolicyMaxRetries: 5 },
    networking: { privateNetworkEndpoint: "drukapi" },
  });

  return project("victorious-vision", {
    variables: { managed: false },
    resources: [_drukapi],
  });
});
