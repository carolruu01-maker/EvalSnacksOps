"use client";
export default function GlobalError({ reset }: { reset: () => void }) { return <html lang="zh-CN"><body style={{ fontFamily: "sans-serif", padding: 48 }}><h1>SnackOps 暂时无法加载</h1><p>应用遇到了错误，请重试。</p><button onClick={reset}>重试</button></body></html>; }
