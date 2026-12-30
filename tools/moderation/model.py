# Letter-pair scores for backend/moderation.sql: how usual it is for one letter to follow another. Needs: pip install wordfreq
import re,unicodedata,math,random,json
from wordfreq import top_n_list,zipf_frequency
def norm(t):
    t=unicodedata.normalize('NFKD',t.lower());t=re.sub('[\u0300-\u036f\u0610-\u061a\u064b-\u065f\u0670\u0640]','',t)
    return t.translate(str.maketrans('ٱىةکگپچڤی','ايهككبجفي'))
AR='ابتثجحخدذرزسشصضطظعغفقكلمنهويء';EN='abcdefghijklmnopqrstuvwxyz'
def build(lang,al):
    ws=[norm(w) for w in top_n_list(lang,60000)];ws=[w for w in ws if len(w)>1 and all(c in al for c in w)]
    random.seed(1);random.shuffle(ws);cut=int(len(ws)*.85);tr,te=ws[:cut],ws[cut:]
    n=len(al)+1;c={}
    for w in tr:
        s='^'+w+'^'
        for a,b in zip(s,s[1:]):c[a+b]=c.get(a+b,0)+1
    tot={}
    for k,v in c.items():tot[k[0]]=tot.get(k[0],0)+v
    M={a+b:round(10*math.log2((c.get(a+b,0)+.3)/(tot.get(a,0)+.3*n))) for a in '^'+al for b in '^'+al}
    return M,te
def sq(w):return re.sub(r'(.)\1{2,}',r'\1',w)
def sc(M,w):
    s='^'+w+'^';return sum(M[a+b] for a,b in zip(s,s[1:]))/(len(s)-1)/10
out={}
for lang,al in(('ar',AR),('en',EN)):
    M,te=build(lang,al);out[lang]=M
    random.seed(2)
    for L in(4,5,6,8,10):
        g=sorted(sc(M,w) for w in te if len(w)==L);r=sorted(sc(M,''.join(random.choice(al) for _ in range(L))) for _ in range(3000))
        print(lang,L,len(g),'real 0.1%%,1%%,5%%: %.1f %.1f %.1f'%(g[len(g)//1000],g[len(g)//100],g[len(g)//20]),'| random caught at -6:%d%% -5.5:%d%% -6.5:%d%%'%tuple(100*sum(x<t for x in r)//3000 for t in(-6,-5.5,-6.5)))
    for w in({'ar':'حلو كتير بجنن بتجنن هالشغل منيح ازاز فظيع قمر روعه شسيبلاتن كمنشسيب ضصثقفغ يبلتمن خهعغفق تبلنمو هدشس مبروك هالمجسمات شغلكم','en':'nice awesome strengths rhythm kteer 7elo asdfgh jkhgfkjh qwerty dfgkjh sdfsdf jacket pencil lkjdsf figurine'}[lang]).split():
        w=norm(w);print(w,round(sc(M,w),1) if all(c in al for c in w) else '-',end='  ')
    print()
json.dump(out,open('model.json','w'),ensure_ascii=False,separators=(',',':'))
