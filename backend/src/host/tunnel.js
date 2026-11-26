// Port the renderer (renderer/server.mjs) is reachable on from this process.
export const TUNNEL_MOTION_PORT = Number(process.env.MOTION_RENDERER_PORT || 8003)
