#!/usr/bin/env node
/**
 * 案例总览「动画版」入口辅助 CLI。
 * 具体扫描 / 注入逻辑在 lib/case-index.mjs；这里只做参数转发。
 */

import { runCaseIndexCli } from './lib/case-index.mjs'

runCaseIndexCli()
