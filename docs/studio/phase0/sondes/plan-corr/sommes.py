L = {
 'SM-00a':(8,15),'SM-00b':(12,25),'SM-00c':(8,15),'CORR':(4,8),
 'SM-01':(25,40),'SM-02':(12,20),'SM-03':(15,25),'SM-04':(8,15),'SM-05':(40,60),
 'SM-06':(35,55),'SM-07':(20,30),'SM-08':(55,85),'SM-08b':(5,12),'SM-09':(25,40),
 'SM-10':(35,55),'SM-11':(10,20),'SM-12':(20,35),'SM-13':(45,70),'SM-13b':(15,30),
 'SM-14':(25,40),'SM-15':(25,40),'SM-16':(8,15),'SM-17':(45,65),'SM-18':(25,40),
 'SM-19':(15,25),'SM-20':(25,40),'SM-21':(35,55),'SM-22':(25,45),'SM-23':(12,25),
 'SM-24a':(4,8),'SM-24':(30,60),'SM-25':(15,30),'SM-26':(12,22),'SM-27':(25,45),
}
s=lambda ks:(sum(L[k][0] for k in ks),sum(L[k][1] for k in ks))
studio=[k for k in L if k!='CORR']
print('lots Studio',len(studio),'total Studio',s(studio),'avec CORR',s(L))
crit=['SM-00b','SM-01','SM-02','SM-03','SM-06','SM-08','SM-10','SM-13','SM-15','SM-17','SM-21','SM-27','SM-22','SM-25']
print('critique',len(crit),s(crit))
alt=['SM-00c','SM-05','SM-07']; print('branche SM-00c->SM-05->SM-07',s(alt),'vs SM-00b->01->02->03',s(['SM-00b','SM-01','SM-02','SM-03']))
sans=['SM-00a','SM-00b','SM-00c','CORR','SM-01','SM-02','SM-03','SM-04','SM-05','SM-06','SM-07','SM-09']
print('sans reponse structurante',s(sans))
dsi=['SM-24a','SM-24']; print('DSI',s(dsi)); print('hors DSI (avec CORR)', (s(L)[0]-s(dsi)[0], s(L)[1]-s(dsi)[1]))
