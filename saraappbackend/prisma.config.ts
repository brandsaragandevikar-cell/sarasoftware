import { definePrismaConfig } from "prisma/config";
import { defineConfig as orm, prisma7Schema } from "@prisma/orm-postgres/config";

export default definePrismaConfig({
  orm: orm({
    contract: prisma7Schema("prisma/schema.prisma"),
    output: "src/prisma",
    db: { connection: process.env["DATABASE_URL"]! },
  }),
  skills: {
    agents: ["claude", "cursor", "agents", "devin"],
  },
});
