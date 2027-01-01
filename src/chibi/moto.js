// SHIGUSA の studio/moto.js の写し（scripts/utsusu-shigusa.mjs）。ここは直さない
// 公式の形のまま見る（見くらべ・報告用）: 画面の番地に #moto=ude,kusari のように付けて開くと、その直しだけ外れる
//   kata=肩・わきと肩掛け ／ suso=すそ（於兎・咲耶・紫苑・ヤーマ）と太もも ／ niku=前腕・籠手の内側・すね・白い服の裏地
//   ude=カルマの左の前腕（長さも太さも） ／ futosa=そのうち、ひじと腕当ての太さだけ ／ kusari=カルマの鎖 ／ yubi=自前の指の関節 ／ tsume=手をひとつにまとめる（外すと、爪が置き去りになる前の傷が出る。公式の形ではない）／ te=咲耶の手 ／ sode=トバリとヤーマの袖 ／ hiji=袖の中のひじ（トバリ・ヤーマ） ／ kuchi=開いたままの口 ／ mimi=於兎の人の耳
//   nagai=鉄球ありのカルマを、短い腕（12-30 から）にする前の、長い腕と前の持ち方で見る。ude・futosa を付けた時も、前の長い腕になる
export const MOTO = new Set((globalThis.location?.hash?.match(/moto=([a-z,]+)/)?.[1] || '').split(',').filter(Boolean));
