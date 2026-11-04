L = {
 'SM-01':(8,15),'SM-02':(12,25),'SM-03':(8,15),'SM-04':(25,40),'SM-05':(8,15),'SM-06':(12,22),
 'SM-07':(8,14),'SM-08':(8,14),'SM-09':(38,56),'SM-10':(20,30),'SM-11':(38,60),'SM-12':(25,40),
 'SM-13':(50,78),'SM-14':(35,55),'SM-15':(10,20),'SM-16':(20,35),'SM-17':(35,55),'SM-18':(25,40),
 'SM-19':(18,35),'SM-20':(25,40),'SM-21':(8,15),'SM-22':(45,65),'SM-23':(25,40),'SM-24':(15,25),
 'SM-25':(25,40),'SM-26':(35,55),'SM-27':(25,45),'SM-28':(5,12),'SM-29':(25,45),'SM-30':(12,25),
 'SM-31':(4,8),'SM-32':(30,60),'SM-33':(12,22),'SM-34':(15,30),'SM-35':(12,20)}
H = {'CORR-MIGRATIONS-FIGEES':(4,8),'MAJ-DEPENDANCES':(6,15)}
def s(keys): return (sum(L[k][0] for k in keys), sum(L[k][1] for k in keys))
studio=[k for k in L if k!='SM-35']
print('nb lots studio (hors SM-35):',len(studio),'total',s(studio))
print('avec SM-35',s(list(L)))
nodsi=[k for k in studio if k not in ('SM-31','SM-32')]
print('sans DSI',s(nodsi))
nocond=[k for k in studio if k not in ('SM-28',)]
print('sans SM-28 conditionnel',s(nocond))
ready=['SM-01','SM-02','SM-03','SM-04','SM-05','SM-06','SM-07','SM-08']
print('readyNow studio',s(ready),'+hors',(s(ready)[0]+4+6, s(ready)[1]+8+15))
crit=['SM-02','SM-04','SM-06','SM-07','SM-11','SM-13','SM-14','SM-17','SM-20','SM-22','SM-26','SM-27','SM-29','SM-34']
print('chemin critique',len(crit),s(crit))
branch=['SM-03','SM-09','SM-10']; print('branche maquette->SM-11',s(branch))
branch2=['SM-02','SM-04','SM-06','SM-07']; print('branche noyau->SM-11',s(branch2))
noanswer=['SM-09','SM-10','SM-11','SM-12']; print('sans question mais apres reponses',s(noanswer))
