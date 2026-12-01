# 구글 시트 디자인을 Sheets API batchUpdate 요청(JSON)으로 만드는 도구. Design.gs와 같은 규격.
# 사용: python3 tools/sheet_design_requests.py 수강생|출석|...|cond|order  → 출력 JSON을 batchUpdate에 그대로
import json, sys
def rgb(h):
    h=h.lstrip('#'); return {"red":round(int(h[0:2],16)/255,3),"green":round(int(h[2:4],16)/255,3),"blue":round(int(h[4:6],16)/255,3)}
def cs(h): return {"rgbColor":rgb(h)}
INK='#2B2620'; WHITE='#FFFFFF'
GROUP={ # tab, header, light band, header text
 'daily': ('#FFC21A','#FFC21A','#FFF9E6',INK),
 'screen':('#8E5BD8','#8E5BD8','#F6F1FD',WHITE),
 'class': ('#2F80D1','#2F80D1','#EEF5FC',WHITE),
 'system':('#9A948A','#8A8378','#F6F5F2',WHITE),
 'guide': (INK,INK,'#F6F3EC',WHITE),
}
AUTO_HEAD='#5E574E'; AUTO_CELL='#F1EEE8'; AUTO_TEXT='#6B6258'
def gr(sid,r0,r1,c0,c1):
    g={"sheetId":sid}
    if r0 is not None: g["startRowIndex"]=r0
    if r1 is not None: g["endRowIndex"]=r1
    if c0 is not None: g["startColumnIndex"]=c0
    if c1 is not None: g["endColumnIndex"]=c1
    return g
def fmt(sid,r0,r1,c0,c1,f,fields):
    return {"repeatCell":{"range":gr(sid,r0,r1,c0,c1),"cell":{"userEnteredFormat":f},"fields":fields}}
def width(sid,ws):
    out=[]
    for i,w in enumerate(ws):
        if w: out.append({"updateDimensionProperties":{"range":{"sheetId":sid,"dimension":"COLUMNS","startIndex":i,"endIndex":i+1},"properties":{"pixelSize":w},"fields":"pixelSize"}})
    return out
def hidecol(sid,c0,c1,h=True):
    return {"updateDimensionProperties":{"range":{"sheetId":sid,"dimension":"COLUMNS","startIndex":c0,"endIndex":c1},"properties":{"hiddenByUser":h},"fields":"hiddenByUser"}}
def rowh(sid,r0,r1,px):
    return {"updateDimensionProperties":{"range":{"sheetId":sid,"dimension":"ROWS","startIndex":r0,"endIndex":r1},"properties":{"pixelSize":px},"fields":"pixelSize"}}
def cf(sid,r0,r1,c0,c1,formula,f):
    return {"addConditionalFormatRule":{"index":0,"rule":{"ranges":[gr(sid,r0,r1,c0,c1)],"booleanRule":{"condition":{"type":"CUSTOM_FORMULA","values":[{"userEnteredValue":formula}]},"format":f}}}}
def bg(h): return {"backgroundColorStyle":cs(h)}
def tf(**k):
    t={}
    if 'color' in k: t["foregroundColorStyle"]=cs(k.pop('color'))
    t.update(k); return {"textFormat":t}

TABS=[ # name,sid,group,ncols,rows,headcolors(dict col->hex) ,auto cols, widths, center cols, formats{col:pattern}, wrapcols
 dict(n='수강생',keepw=1,sid=1,g='daily',nc=22,rows=200,auto=[0,5,6,7,19,20,21],
      heads={**{c:'#FFC21A' for c in [1,2,3,4]},**{c:'#B79BEA' for c in [8,9,10,11]},**{c:'#DCCDF6' for c in [12,13,14,15]},**{c:'#BFD9F2' for c in [16,17,18]}},
      w=[64,96,112,58,58,74,74,128,64,84,72,130,170,170,200,110,80,100,180,90,70,128],
      center=[0,2,3,4,5,6,8,16,17,19,20],dates={7:'m/d (ddd) hh:mm',21:'m/d (ddd) hh:mm'},sections=[5,8,12,16,19]),
 dict(n='출석',sid=12,g='daily',nc=8,rows=3000,auto=[],w=[132,104,64,84,56,52,56,140],center=[1,2,4,5,6],dates={0:'m/d (ddd) hh:mm',1:'yyyy-mm-dd (ddd)'}),
 dict(n='보석기록',sid=1352572884,g='daily',nc=7,rows=1000,auto=[],w=[132,104,64,84,64,320,110],center=[1,2,4],dates={0:'m/d (ddd) hh:mm',1:'yyyy-mm-dd (ddd)'},nums={4:'+0;-0;0'}),
 dict(n='상점',keepw=1,sid=1689051792,g='screen',nc=6,rows=1000,auto=[0,1,2],w=[80,110,170,90,60,340],center=[0,1,3,4]),
 dict(n='대사',keepw=1,sid=1199459517,g='screen',nc=8,rows=1000,auto=[],w=[50,74,110,160,520,90,60,180],center=[0,1,5,6],wrap=[4]),
 dict(n='강사진',sid=551537426,g='screen',nc=6,rows=1000,auto=[5],w=[50,70,130,110,110,180],center=[0,1]),
 dict(n='반',sid=10,g='class',nc=11,rows=50,auto=[],w=[56,90,90,104,104,80,50,64,64,220,80],center=[0,5,6,7,8,10],dates={3:'yyyy-mm-dd (ddd)',4:'yyyy-mm-dd (ddd)'},hide=[(2,3)]),
 dict(n='주간테마',sid=14,g='class',nc=5,rows=100,auto=[],w=[132,100,220,380,80],center=[1,4]),
 dict(n='설정',sid=3,g='class',nc=3,rows=21,auto=[0],w=[140,220,560],center=[],editcell=1),
 dict(n='강사',sid=11,g='system',nc=12,rows=50,auto=[5,6,7,8,9,10,11],heads={c:'#9A948A' for c in [0,1,2,3,4]},w=[90,80,60,100,60,120,90,140,128,64,128,128],center=[2,4,9],dates={8:'m/d hh:mm',10:'m/d hh:mm',11:'m/d (ddd) hh:mm'},hide=[(5,8)]),
 dict(n='변경기록',sid=6,g='system',nc=6,rows=500,auto=[],w=[140,120,90,170,220,340],center=[],dates={0:'yyyy-mm-dd hh:mm'}),
 dict(n='접속기록',sid=5,g='system',nc=5,rows=2000,auto=[],w=[140,104,80,220,90],center=[1,2,4],dates={0:'yyyy-mm-dd hh:mm',1:'yyyy-mm-dd (ddd)'}),
]
def runs(cols):
    cols=sorted(cols); out=[]
    for c in cols:
        if out and out[-1][1]==c: out[-1][1]=c+1
        else: out.append([c,c+1])
    return out
def tab_requests(t):
    sid,nc,rows=t['sid'],t['nc'],t['rows']
    tabc,headc,light,headtext=GROUP[t['g']]
    R=[]
    R.append({"updateSheetProperties":{"properties":{"sheetId":sid,"tabColorStyle":cs(tabc),"gridProperties":{"frozenRowCount":1}},"fields":"tabColorStyle,gridProperties.frozenRowCount"}})
    # whole data area: middle align, font 10
    R.append(fmt(sid,1,rows,0,nc,{"verticalAlignment":"MIDDLE","textFormat":{"fontSize":10}},"userEnteredFormat.verticalAlignment,userEnteredFormat.textFormat.fontSize"))
    # header base
    R.append(fmt(sid,0,1,0,nc,{**bg(headc),"horizontalAlignment":"CENTER","verticalAlignment":"MIDDLE","wrapStrategy":"WRAP",**tf(bold=True,fontSize=10,color=headtext)},"userEnteredFormat.backgroundColorStyle,userEnteredFormat.horizontalAlignment,userEnteredFormat.verticalAlignment,userEnteredFormat.wrapStrategy,userEnteredFormat.textFormat"))
    hc={}
    for c,h in t.get('heads',{}).items(): hc.setdefault(h,[]).append(c)
    for h,cols in hc.items():
        txt = INK if h in ('#FFC21A','#B79BEA','#DCCDF6','#BFD9F2') else WHITE
        for a,b in runs(cols): R.append(fmt(sid,0,1,a,b,{**bg(h),**tf(bold=True,fontSize=10,color=txt)},"userEnteredFormat.backgroundColorStyle,userEnteredFormat.textFormat"))
    for a,b in runs(t['auto']):
        R.append(fmt(sid,0,1,a,b,{**bg(AUTO_HEAD),**tf(bold=True,fontSize=10,color=WHITE)},"userEnteredFormat.backgroundColorStyle,userEnteredFormat.textFormat"))
        R.append(fmt(sid,1,rows,a,b,{**bg(AUTO_CELL),**tf(fontSize=10,color=AUTO_TEXT)},"userEnteredFormat.backgroundColorStyle,userEnteredFormat.textFormat"))
    R.append(rowh(sid,0,1,38))
    R.append(rowh(sid,1,rows,26))
    # header bottom border
    R.append({"updateBorders":{"range":gr(sid,0,1,0,nc),"bottom":{"style":"SOLID_MEDIUM","colorStyle":cs(INK)}}})
    for c in t.get('sections',[]):
        R.append({"updateBorders":{"range":gr(sid,0,rows,c,c+1),"left":{"style":"SOLID_MEDIUM","colorStyle":cs('#8A8378')}}})
    for a,b in runs(t['center']):
        R.append(fmt(sid,1,rows,a,b,{"horizontalAlignment":"CENTER"},"userEnteredFormat.horizontalAlignment"))
    for c,p in t.get('dates',{}).items():
        R.append(fmt(sid,1,rows,c,c+1,{"numberFormat":{"type":"DATE_TIME","pattern":p}},"userEnteredFormat.numberFormat"))
    for c,p in t.get('nums',{}).items():
        R.append(fmt(sid,1,rows,c,c+1,{"numberFormat":{"type":"NUMBER","pattern":p}},"userEnteredFormat.numberFormat"))
    for c in t.get('wrap',[]):
        R.append(fmt(sid,1,rows,c,c+1,{"wrapStrategy":"WRAP"},"userEnteredFormat.wrapStrategy"))
    if 'editcell' in t:
        c=t['editcell']; R.append(fmt(sid,1,rows,c,c+1,{**bg('#FFF4CC'),**tf(bold=True,fontSize=10,color=INK)},"userEnteredFormat.backgroundColorStyle,userEnteredFormat.textFormat"))
    if not t.get('keepw'): R += width(sid,t['w'])
    for a,b in t.get('hide',[]): R.append(hidecol(sid,a,b))
    R.append({"addBanding":{"bandedRange":{"range":gr(sid,1,rows,0,nc),"rowProperties":{"firstBandColorStyle":cs(WHITE),"secondBandColorStyle":cs(light)}}}})
    return R

GREEN_BG='#E3F4E8'; RED_BG='#FDE7E4'; RED='#C5221F'; GREEN='#1E8E3E'; GREY='#9E9E9E'
def cond_requests():
    R=[]
    # 수강생: 기존 3개 규칙 지우기 (index 0 세 번)
    for _ in range(3): R.append({"deleteConditionalFormatRule":{"sheetId":1,"index":0}})
    R.append(cf(1,1,200,0,22,'=AND($V2<>"",$V2>NOW())',{**bg(RED_BG),**tf(color=RED,bold=True)}))
    R.append(cf(1,1,200,1,2,'=AND($H2<>"",INT($H2)=TODAY())',{**bg('#C8EBD2'),**tf(bold=True,color='#14532D')}))
    R.append(cf(1,1,200,0,22,'=$E2="중지"',{**tf(color=GREY,strikethrough=True)}))
    R.append(cf(1,1,200,0,1,'=AND($A2<>"",COUNTIF($A$2:$A,$A2)>1)',{**bg(RED_BG),**tf(color=RED,bold=True)}))
    R.append({"addConditionalFormatRule":{"index":0,"rule":{"ranges":[gr(1,1,200,5,6)],"gradientRule":{"minpoint":{"colorStyle":cs('#FFFFFF'),"type":"NUMBER","value":"0"},"maxpoint":{"colorStyle":cs('#FFC21A'),"type":"NUMBER","value":"150"}}}}})
    # 출석: 오늘 줄 초록, 1~3등
    R.append(cf(12,1,3000,0,8,'=$B2=TODAY()',{**bg(GREEN_BG)}))
    R.append(cf(12,1,3000,5,6,'=AND($B2=TODAY(),$F2=1)',{**bg('#FFD54A'),**tf(bold=True)}))
    R.append(cf(12,1,3000,5,6,'=AND($B2=TODAY(),$F2=2)',{**bg('#DDE3EA'),**tf(bold=True)}))
    R.append(cf(12,1,3000,5,6,'=AND($B2=TODAY(),$F2=3)',{**bg('#F2C9A0'),**tf(bold=True)}))
    # 보석기록: + 초록, - 빨강, 오늘
    R.append(cf(1352572884,1,1000,4,5,'=$E2>0',{**tf(color=GREEN,bold=True)}))
    R.append(cf(1352572884,1,1000,4,5,'=$E2<0',{**tf(color=RED,bold=True)}))
    R.append(cf(1352572884,1,1000,0,7,'=$B2=TODAY()',{**bg(GREEN_BG)}))
    # 상점: 판매 안 함 회색, 종류 칩
    R.append(cf(1689051792,1,1000,0,6,'=AND($B2<>"",$E2=FALSE)',{**tf(color=GREY,strikethrough=True)}))
    for k,col in [('모자 색','#FFE9A8'),('표정','#D6E6FA'),('손 소품','#F8D9D2'),('단계','#D5EFDC')]:
        R.append(cf(1689051792,1,1000,0,1,'=$A2="%s"'%k,{**bg(col),**tf(bold=True,color=INK)}))
    # 대사: 꺼짐 회색, 누가 칩
    R.append(cf(1199459517,1,1000,0,8,'=AND($E2<>"",$A2=FALSE)',{**tf(color=GREY,strikethrough=True)}))
    for k,col in [('수강생','#FFE9A8'),('강사님','#D6E6FA'),('전도사님','#D5EFDC')]:
        R.append(cf(1199459517,1,1000,1,2,'=$B2="%s"'%k,{**bg(col),**tf(bold=True,color=INK)}))
    # 강사진: 꺼짐
    R.append(cf(551537426,1,1000,0,6,'=AND($B2<>"",$A2=FALSE)',{**tf(color=GREY,strikethrough=True)}))
    # 반: 기간 끝난 반 회색
    R.append(cf(10,1,50,0,11,'=AND($E2<>"",$E2<TODAY())',{**tf(color=GREY)}))
    # 주간테마: 지금 테마 강조 (시작일<=오늘 중 가장 늦은 것)
    R.append(cf(14,1,100,0,5,'=AND($A2<>"",$A2=MAXIFS($A$2:$A,$A$2:$A,"<="&TODAY()))',{**bg(GREEN_BG),**tf(bold=True)}))
    R.append(cf(14,1,100,0,5,'=AND($A2<>"",$A2>TODAY())',{**tf(color='#2F80D1')}))
    # 강사: 중지
    R.append(cf(11,1,50,0,12,'=$E2="중지"',{**tf(color=GREY,strikethrough=True)}))
    return R

def order_requests():
    order=[1553911185,0,1,12,1352572884,1689051792,1199459517,551537426,10,14,3,11,6,5]
    return [{"updateSheetProperties":{"properties":{"sheetId":s,"index":i},"fields":"index"}} for i,s in enumerate(order)]

if __name__=='__main__':
    part=sys.argv[1]
    if part=='order': R=order_requests()
    elif part=='cond': R=cond_requests()
    else: R=tab_requests([t for t in TABS if t['n']==part][0])
    print(json.dumps(R,ensure_ascii=False,separators=(',',':')))
