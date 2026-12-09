import { Jinter } from 'jintr';
import { Platform, type Types } from 'youtubei.js/react-native';

let evaluatorConfigured = false;

function runWithJinter(code: string): Types.EvalResult {
  const jinter = new Jinter();
  const globals: Record<string, unknown> = {
    Object,
    Function,
    Boolean,
    Symbol,
    Error,
    TypeError,
    RangeError,
    RegExp,
    JSON,
    Map,
    Set,
    Uint8Array,
    ArrayBuffer,
    URL,
    URLSearchParams,
    encodeURIComponent,
    decodeURIComponent,
    encodeURI,
    decodeURI,
    parseInt,
    parseFloat,
    isNaN,
    isFinite,
    atob: globalThis.atob,
    btoa: globalThis.btoa,
    globalThis,
  };

  for (const [key, value] of Object.entries(globals)) {
    jinter.scope.set(key, value);
  }

  return jinter.evaluate(`(function() {\n${code}\n})()`) as Types.EvalResult;
}

/**
 * Installs Platform.shim.eval for deciphering YouTube player signatures and n-sig parameters.
 * Uses Hermes's native Function constructor (supports modern ClassExpression inside YouTube base.js)
 * with Jinter AST evaluation as fallback.
 */
export function configureYouTubeEvaluator(): void {
  if (evaluatorConfigured) {
    return;
  }
  evaluatorConfigured = true;

  Platform.shim.eval = async (
    data: Types.BuildScriptResult,
    _env: Record<string, Types.VMPrimative>
  ): Promise<Types.EvalResult> => {
    try {
      const fn = new Function(data.output) as () => Types.EvalResult;
      return fn();
    } catch {
      return runWithJinter(data.output);
    }
  };
}
