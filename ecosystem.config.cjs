module.exports = {
  apps: [
    {
      name: 'momang-show-platform',
      script: './server/index.mjs',
      cwd: __dirname,
      instances: 1,
      exec_mode: 'fork',
      autorestart: true,
      max_memory_restart: '512M',
      env: {
        NODE_ENV: 'production',
        PORT: 4001,
        HOST: '127.0.0.1',
      },
    },
    {
      name: 'momang-og-server',
      script: './server/ogServer.mjs',
      cwd: __dirname,
      instances: 1,
      exec_mode: 'fork',
      autorestart: true,
      max_memory_restart: '256M',
      env: {
        NODE_ENV: 'production',
        OG_HOST: '127.0.0.1',
        OG_PORT: 4002,
        PUBLIC_BASE_URL: 'https://momangshow.vn',
        OG_API_BASE_URL: 'http://127.0.0.1:4000/api/v1',
        OG_INTERNAL_MEDIA_ORIGIN: 'http://127.0.0.1:4000',
      },
    },
  ],
};
