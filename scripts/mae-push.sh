#!/bin/sh
# 出す前の門番 — 包む前の公式の歌（oto/uta/*.m4a など）と、素材蔵の3Dの原本（*.glb）を履歴に含む枝は、外へ出さない
# 置き方: cp scripts/mae-push.sh .git/hooks/pre-push && chmod +x .git/hooks/pre-push （フックは git に入らないので、写しをここに持つ）
# 公式の歌は「作品に組み込んで公開」はよく、「楽曲そのままの単体再配布」はいけない。作業の枝の履歴には、包む前のものが残っている
nashi=0000000000000000000000000000000000000000
# 通してよい物は、中身の番号で一つだけ（2027-01-01 オーナー承認）: ugoki/te.glb ＝ 公式ちび3D『於兎』（CC BY 4.0）の肌の部品だけの抜き出し。中身が変われば、また止まる
yoi=6c47a8d81469b91fd68d313a628776892be476c2
while read -r _na sha _saki _sakisha; do
  [ "$sha" = "$nashi" ] && continue
  aru=$(git rev-list --objects "$sha" --not --remotes=origin | grep -E ' (.*/)?oto/uta/[^/]*\.(m4a|mp3|wav|aac|flac)$| [^ ]*\.glb$' | grep -v -E "^$yoi (shin/)?ugoki/te\.glb$" | head -3)
  if [ -n "$aru" ]; then
    echo "止めました。この枝の履歴に、外へ出してはいけない素材が入っています:" >&2
    echo "$aru" >&2
    echo "中身だけを一つのコミットにまとめた枝を作って、そちらを出してください（docs/DEVELOPMENT.md）" >&2
    exit 1
  fi
done
exit 0
