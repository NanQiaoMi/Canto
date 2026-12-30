import { setStageSource } from "@/lib/visualization/stageLoader";

/** 登记可视化的代码从哪里下载。主页面和「拓展」面板都要用，引入一次就登记好 */
setStageSource(() => import("./VisualizationView").then((m) => m.VisualizationView));
