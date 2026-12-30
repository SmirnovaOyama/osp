/* The parts brought over from Journal ask for their words in English and get
   them here. The site itself is in simplified Chinese only. */

const ZH: Record<string, string> = {
    ', Back': '，返回',
    Clear: '清除',
    'Keep it': '保留',
    '1 session': '1 题',
    '{0} sessions': '{0} 题',
    'Sessions over time': '每天做的题数',
    'Nothing logged': '没有做题',
    'Tap a bar to read it.': '点一根柱子查看详情。',
};

export function tr(text: string, values?: Record<string, string | number>): string {
    let out = ZH[text] ?? text;
    for (const [k, v] of Object.entries(values ?? {})) out = out.split(`{${k}}`).join(String(v));
    return out;
}
