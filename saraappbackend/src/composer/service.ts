import { pathToFileURL } from 'node:url';
import { compute } from '@prisma/composer-prisma-cloud';
import node from '@prisma/composer/node';
import { postgres, dataContract } from '@prisma/composer-prisma-cloud/orm';
import { secretString } from '@prisma/composer/arktype';
import { type } from 'arktype';
import type { Contract } from '../prisma/contract';
import contractJson from '../prisma/contract.json';

export const catalogData = dataContract<Contract>(contractJson);

// The service declaration of the app. The app imports it at run time for its
// database binding and its input, so it is compiled into the build output.
const service = compute({
  name: 'api',
  deps: { db: postgres(catalogData) },
  input: type({
    jwtSecret: secretString(),
    jwtRefreshSecret: secretString(),
  }),
  build: node({
    // This file is authored in TypeScript and compiled to CommonJS, where
    // import.meta.url does not exist; __filename is the same file.
    module:
      typeof __filename === 'string'
        ? pathToFileURL(__filename).href
        : 'file://service.ts',
    entry: '../main.js',
    dependencies: 'external',
  }),
});

export default service;
