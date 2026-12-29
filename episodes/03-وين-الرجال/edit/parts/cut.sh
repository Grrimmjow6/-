#!/bin/bash
# Cut the finished episode into five 16:9 parts with a badge and a "to be continued" card.
F="../../الحلقة3-وين-الرجال.mp4"; O=../out
S=(x 0 36.4667 81.6333 109.93 156.5667); T=(x 36.3 81.4 109.9 156.3 218.1)
n=$1; a=${S[$n]}; b=${T[$n]}; d=$(python3 -c "print(round($b-$a,3))")
if [ $n = 4 ]; then V="[0:v]trim=start_frame=6,setpts=PTS-STARTPTS[p];[1:v]trim=start_frame=3409:end=156.3,setpts=PTS-STARTPTS[q];[p][q]concat=n=2:v=1:a=0,tpad=start_duration=0.5:start_mode=clone[v0]"; IN=(-i $O/s04.mp4 -i $O/ep3.mp4)
else V="[0:v]trim=$a:$b,setpts=PTS-STARTPTS[v0];[1:v]nullsink"; IN=(-i $O/ep3.mp4 -f lavfi -i color=black:s=16x16:d=0.1); fi
fo=$(python3 -c "print($d-0.35)")
G="$V;[v0][3:v]overlay=36:H-h-30,format=yuv420p,setsar=1,fps=30[vm];[2:a]atrim=$a:$b,asetpts=PTS-STARTPTS,aresample=48000,afade=t=in:d=0.12"
if [ $n -lt 5 ]; then
 G="$G,afade=t=out:st=$fo:d=0.35[am];[4:v]scale=1920:1080,fps=30,format=yuv420p,setsar=1,fade=t=in:d=0.2[ve];[5:a]aresample=48000,aformat=channel_layouts=stereo,volume=0.5,apad,atrim=0:2.6[ae];[vm][am][ve][ae]concat=n=2:v=1:a=1[v][a]"
 X=(-loop 1 -t 2.6 -i end$n.png -i ../public/music2/sting.mp3)
else G="$G[a];[vm]null[v]"; X=(); fi
ffmpeg -v error -y -threads 2 "${IN[@]}" -i "$F" -i badge$n.png "${X[@]}" -filter_complex "$G" -map "[v]" -map "[a]" -map_metadata -1 -c:v libx264 -preset medium -crf 21 -c:a aac -b:a 192k -movflags +faststart "../../الجزء$n.mp4"
