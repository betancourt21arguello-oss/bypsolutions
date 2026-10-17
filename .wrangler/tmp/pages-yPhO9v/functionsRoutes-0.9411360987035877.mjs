import { onRequest as __empowerlink___path___js_onRequest } from "D:\\crm byp solutions\\functions\\empowerlink\\[[path]].js"
import { onRequest as __cedula_ve_js_onRequest } from "D:\\crm byp solutions\\functions\\cedula-ve.js"

export const routes = [
    {
      routePath: "/empowerlink/:path*",
      mountPath: "/empowerlink",
      method: "",
      middlewares: [],
      modules: [__empowerlink___path___js_onRequest],
    },
  {
      routePath: "/cedula-ve",
      mountPath: "/",
      method: "",
      middlewares: [],
      modules: [__cedula_ve_js_onRequest],
    },
  ]