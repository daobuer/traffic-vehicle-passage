import { defineConfig } from 'vite';

/** 读取沙箱为当前预览实例分配的端口；本地直接运行 Vite 时回退到 5000。 */
const deployPort: string = process.env.DEPLOY_RUN_PORT || '5000';

/** 将端口字符串转换为 Vite 可识别的数字端口。 */
const port: number = Number(deployPort);

// 仅配置 Vite 自带的开发与静态预览服务，不包含任何业务服务端或 API。
export default defineConfig({
  // 使用相对资源路径，让构建后的静态文件可以部署在子目录中。
  base: './',
  build: {
    // 源码按 ES2019 编写，产物额外降级到 ES2015 / Safari 12，以兼顾 iOS 12。
    target: ['es2015', 'safari12'],
    // CSS 同样针对 Safari 12 做兼容性降级。
    cssTarget: ['safari12'],
    // 纯静态小游戏无需生成 source map。
    sourcemap: false,
  },
  server: {
    // 监听所有网卡，供沙箱预览代理访问。
    host: '0.0.0.0',
    // 使用环境变量端口，避免多工作区之间互相抢占端口。
    port,
    // 允许预览域名访问 Vite 开发服务。
    allowedHosts: true,
    hmr: {
      // 保留沙箱使用的热更新通道与路径。
      overlay: true,
      path: '/hot/vite-hmr',
      port: 6000,
      clientPort: 443,
      timeout: 30000,
    },
    watch: {
      // 沙箱文件系统需要轮询才能稳定触发 HMR。
      usePolling: true,
      interval: 100,
    },
  },
  preview: {
    // 生产构建仅由 Vite Preview 提供静态文件。
    host: '0.0.0.0',
    port,
    allowedHosts: true,
  },
});
