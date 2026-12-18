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
  ],
};
