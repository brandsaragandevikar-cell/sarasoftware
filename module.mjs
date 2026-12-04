import { appRoot, isNode } from '@prisma/composer';
import { variable } from '@prisma/composer-prisma-cloud';
import { postgres } from '@prisma/composer-prisma-cloud/orm';
import * as serviceModule from './saraappbackend/dist/composer/service.js';

// The declaration is compiled to CommonJS by tsc; pick the service node out
// of the module whatever interop shape the import yields.
const service = [serviceModule.default?.default, serviceModule.default, serviceModule].find(isNode);

export default appRoot('sarasoftware', ({ provision }) => {
  const db = provision(
    postgres({
      name: 'db',
      contract: serviceModule.catalogData,
      config: './saraappbackend/prisma.config.ts',
    }),
  );

  const jwtSecret = provision(variable.secret({ name: 'JWT_SECRET' })); // Signs staff and customer JWT access tokens.
  const jwtRefreshSecret = provision(variable.secret({ name: 'JWT_REFRESH_SECRET' })); // Signs staff and customer JWT refresh tokens.

  provision(service, { deps: { db }, input: { jwtSecret, jwtRefreshSecret } });
});
