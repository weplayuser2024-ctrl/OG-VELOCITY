import fs from 'fs';
import path from 'path';

const nmRoot = path.resolve(process.cwd(), 'node_modules');
if (!fs.existsSync(nmRoot)) {
  process.exit(0);
}

const isBuildMode = process.argv.includes('--build');

function rmSafe(targetPath) {
  try {
    if (fs.existsSync(targetPath)) {
      fs.rmSync(targetPath, { recursive: true, force: true });
    }
  } catch {
    // ignore permission or transient errors
  }
}

// 1. Strip all *.map source map files inside node_modules (never needed at build or runtime)
function stripMaps(dir) {
  let entries;
  try {
    entries = fs.readdirSync(dir, { withFileTypes: true });
  } catch {
    return;
  }
  for (const e of entries) {
    const full = path.join(dir, e.name);
    if (e.isDirectory()) {
      stripMaps(full);
    } else if (e.isFile() && e.name.endsWith('.map')) {
      rmSafe(full);
    }
  }
}
stripMaps(nmRoot);

// 2. Prune wrong-ABI Linux optional native binaries (e.g. musl on glibc Linux, or gnu on Alpine musl)
if (process.platform === 'linux' && process.arch === 'x64') {
  let isGlibc = true;
  try {
    const report = process.report?.getReport?.();
    isGlibc = Boolean(report?.header?.glibcVersionRuntime);
  } catch {
    isGlibc = true;
  }
  const unusedAbi = isGlibc ? 'musl' : 'gnu';
  const unusedNativeDirs = [
    `@rolldown/binding-linux-x64-${unusedAbi}`,
    `lightningcss-linux-x64-${unusedAbi}`,
    `@tailwindcss/oxide-linux-x64-${unusedAbi}`,
    '@tailwindcss/oxide-wasm32-wasi',
  ];
  for (const rel of unusedNativeDirs) {
    rmSafe(path.join(nmRoot, rel));
  }
}

// 3. Prune unused non-browser/UMD/CJS/RN/Node/experimental targets from browser-only frontend SDKs
const unusedBrowserSdkPaths = [
  // @firebase/firestore: Vite browser ESM only uses dist/index.esm.js + dist/common-*.esm.js + index.d.ts
  '@firebase/firestore/dist/intermediate',
  '@firebase/firestore/dist/lite',
  '@firebase/firestore/dist/firestore',
  '@firebase/firestore/dist/pipelines.d.ts',
  '@firebase/firestore/dist/internal.pipelines.d.ts',
  '@firebase/firestore/dist/private.pipelines.d.ts',
  '@firebase/firestore/dist/pipelines_extra_lib.txt',

  // @firebase/auth: Vite browser ESM only uses dist/esm + auth-public.d.ts / auth.d.ts / index.d.ts
  '@firebase/auth/dist/web-extension-esm',
  '@firebase/auth/dist/web-extension-cjs',
  '@firebase/auth/dist/cordova',
  '@firebase/auth/dist/rn',
  '@firebase/auth/dist/browser-cjs',
  '@firebase/auth/dist/node',
  '@firebase/auth/dist/node-esm',
  '@firebase/auth/dist/index.webworker.js',
  '@firebase/auth/dist/index.webworker.d.ts',
  '@firebase/auth/dist/src',
  '@firebase/auth/dist/test',

  // @firebase/storage: Vite browser ESM only uses dist/index.esm.js + .d.ts
  '@firebase/storage/dist/node-esm',
  '@firebase/storage/dist/node',
  '@firebase/storage/dist/cjs',

  // lucide-react: Vite ESM only uses dist/esm + dist/lucide-react.d.ts
  'lucide-react/dist/umd',
  'lucide-react/dist/cjs',
  'lucide-react/dynamicIconImports.d.ts',
  'lucide-react/dynamic.d.ts',
  'lucide-react/dist/lucide-react.prefixed.d.ts',
  'lucide-react/dist/lucide-react.suffixed.d.ts',

  // livekit-client: Vite ESM uses dist/livekit-client.esm.mjs and tsc uses dist/src/*.d.ts
  'livekit-client/dist/livekit-client.umd.js',
  'livekit-client/dist/ts4.2',
  'livekit-client/dist/core',
  'livekit-client/src',
  'livekit-client/dist/livekit-client.e2ee.worker.js',
  'livekit-client/dist/livekit-client.e2ee.worker.mjs',
  'livekit-client/dist/livekit-client.fm.worker.js',
  'livekit-client/dist/livekit-client.fm.worker.mjs',

  // @livekit/protocol: keep dist/index.mjs, dist/index.cjs, dist/index.d.ts, semconv.*; strip raw TS src & duplicate .d.cts/.d.mts
  '@livekit/protocol/src',
  '@livekit/protocol/dist/index.d.cts',
  '@livekit/protocol/dist/index.d.mts',
  '@livekit/protocol/dist/semconv.d.cts',
  '@livekit/protocol/dist/semconv.d.mts',

  // Node.js gRPC transport for @firebase/firestore (never imported by Vite browser ESM)
  '@grpc',
  'protobufjs',

  // Optional peer type dependency of typed-emitter/rxjs (never imported at runtime or build)
  'rxjs',

  // Unused react-dom SSR & profiling bundles (app is a client SPA)
  'react-dom/cjs/react-dom-profiling.development.js',
  'react-dom/cjs/react-dom-profiling.profiling.js',
  'react-dom/cjs/react-dom-server.node.development.js',
  'react-dom/cjs/react-dom-server.node.production.js',
  'react-dom/cjs/react-dom-server.edge.development.js',
  'react-dom/cjs/react-dom-server.edge.production.js',
  'react-dom/cjs/react-dom-server.browser.development.js',
  'react-dom/cjs/react-dom-server.browser.production.js',
  'react-dom/cjs/react-dom-server.bun.development.js',
  'react-dom/cjs/react-dom-server.bun.production.js',
  'react-dom/cjs/react-dom-server-legacy.node.development.js',
  'react-dom/cjs/react-dom-server-legacy.node.production.js',
  'react-dom/cjs/react-dom-server-legacy.browser.development.js',
  'react-dom/cjs/react-dom-server-legacy.browser.production.js',

  // qrcode browser UMD bundles (only Node server uses qrcode/lib)
  'qrcode/build',

  // drizzle-orm: app only uses PostgreSQL (node-postgres + pg-core + sql + cache + query-builders)
  'drizzle-orm/aws-data-api',
  'drizzle-orm/better-sqlite3',
  'drizzle-orm/bun-sql',
  'drizzle-orm/bun-sqlite',
  'drizzle-orm/d1',
  'drizzle-orm/durable-sqlite',
  'drizzle-orm/expo-sqlite',
  'drizzle-orm/gel',
  'drizzle-orm/gel-core',
  'drizzle-orm/knex',
  'drizzle-orm/kysely',
  'drizzle-orm/libsql',
  'drizzle-orm/mysql2',
  'drizzle-orm/mysql-core',
  'drizzle-orm/mysql-proxy',
  'drizzle-orm/neon',
  'drizzle-orm/neon-http',
  'drizzle-orm/neon-serverless',
  'drizzle-orm/netlify-db',
  'drizzle-orm/op-sqlite',
  'drizzle-orm/pglite',
  'drizzle-orm/pg-proxy',
  'drizzle-orm/planetscale-serverless',
  'drizzle-orm/postgres-js',
  'drizzle-orm/prisma',
  'drizzle-orm/singlestore',
  'drizzle-orm/singlestore-core',
  'drizzle-orm/singlestore-proxy',
  'drizzle-orm/sqlite-core',
  'drizzle-orm/sqlite-proxy',
  'drizzle-orm/sql-js',
  'drizzle-orm/supabase',
  'drizzle-orm/tidb-serverless',
  'drizzle-orm/vercel-postgres',
  'drizzle-orm/xata-http',
];

for (const rel of unusedBrowserSdkPaths) {
  rmSafe(path.join(nmRoot, rel));
}

// Prune non-ESM @firebase/firestore root dist bundles (.node.mjs, .node.cjs.js, .cjs.js, .rn.js)
const fsDistDir = path.join(nmRoot, '@firebase/firestore/dist');
if (fs.existsSync(fsDistDir)) {
  try {
    for (const name of fs.readdirSync(fsDistDir)) {
      if (/\.(node\.mjs|node\.cjs\.js|cjs\.js|rn\.js)$/.test(name)) {
        rmSafe(path.join(fsDistDir, name));
      }
    }
  } catch {
    // ignore
  }
}

// 4. On production build, clear temporary .cache only (keep .vite intact so dev middleware never hits 504)
if (isBuildMode) {
  rmSafe(path.join(nmRoot, '.cache'));
}
