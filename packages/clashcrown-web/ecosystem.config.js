module.exports = {
  /**
   * Application configuration section
   * http://pm2.keymetrics.io/docs/usage/application-declaration/
   */
  apps: [
    {
      name: 'clashcrown-express',
      script: 'dist/index.js',
      instances: '8',
      exec_mode: 'cluster',
      env: {
        COMMON_VARIABLE: true
      },
      env_production: {
        NODE_ENV: 'production'
      }
    },
    {
      name: 'token-creator',
      script: 'dist/microservices/token-creator/token-creator.js',
      instances: '1',
      exec_mode: 'cluster',
      env: {
        COMMON_VARIABLE: true
      },
      env_production: {
        NODE_ENV: 'production'
      }
    },
    {
      name: 'request-worker',
      script: 'dist/microservices/request-worker/index.js',
      instances: '4',
      exec_mode: 'cluster',
      env: {
        COMMON_VARIABLE: true
      },
      env_production: {
        NODE_ENV: 'production'
      }
    },
    {
      name: 'request-manager',
      script: 'dist/microservices/request-manager/index.js',
      instances: '4',
      exec_mode: 'cluster',
      env: {
        COMMON_VARIABLE: true
      },
      env_production: {
        NODE_ENV: 'production'
      }
    },
  ],
}
