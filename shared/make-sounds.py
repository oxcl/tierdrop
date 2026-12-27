# Original sound effects, synthesised from scratch.
import numpy as np, wave, os, subprocess
R=44100; out=os.path.join(os.path.dirname(os.path.abspath(__file__)),'sounds'); os.makedirs(out,exist_ok=True); rng=np.random.default_rng(4)
t=lambda d: np.arange(int(R*d))/R
def env(x,a=.004,p=5): n=len(x); e=np.exp(-p*np.arange(n)/n); k=int(R*a); e[:k]*=np.linspace(0,1,k); e[-200:]*=np.linspace(1,0,200); return x*e
def tone(f,d,p=5,h=(1,.35,.12),bend=0): x=t(d); ph=2*np.pi*np.cumsum(f*(1+bend*np.exp(-x*40)))/R; return env(sum(a*np.sin(ph*(k+1)) for k,a in enumerate(h)),p=p)
def mix(d,*parts):
  o=np.zeros(int(R*d))
  for at,x,g in parts: s=int(at*R); x=x[:len(o)-s]; o[s:s+len(x)]+=x*g
  return o
def noise(d,lo,hi,p=6):
  n=int(R*d); f=np.fft.rfft(rng.standard_normal(n)); q=np.fft.rfftfreq(n,1/R); f[(q<lo)|(q>hi)]=0; x=np.fft.irfft(f,n); return env(x/np.abs(x).max(),p=p)
def save(n,x,g=.8):
  x=np.tanh(x/np.abs(x).max()*1.1)*g*.9; w=wave.open('/tmp/x.wav','wb'); w.setnchannels(1); w.setsampwidth(2); w.setframerate(R); w.writeframes((x*32767).astype('<i2').tobytes()); w.close()
  subprocess.run(['ffmpeg','-y','-loglevel','error','-i','/tmp/x.wav','-b:a','96k',f'{out}/{n}.mp3'],check=True)
N=lambda m:440*2**((m-69)/12)
save('tap',mix(.09,(0,tone(520,.08,7,bend=.6),1),(0,noise(.02,1500,6000),.25)),.45)
save('pick',mix(.32,(0,tone(N(72),.12,6,bend=.3),1),(.06,tone(N(79),.24,5),1),(0,noise(.03,800,4000),.4)),.65)
save('drop',mix(.25,(0,tone(170,.2,6,(1,.5,.2),bend=1.2),1),(0,noise(.05,200,2500),.6)),.7)
save('tick',mix(.04,(0,tone(1500,.03,8,(1,)),1)),.3)
save('swoosh',mix(.28,(0,noise(.28,500,3500,3)*np.hanning(int(R*.28)),1)),.35)
save('hot',mix(.7,(0,tone(N(64),.2,4),.8),(.1,tone(N(67),.2,4),.8),(.2,tone(N(71),.2,4),.8),(.3,tone(N(76),.4,4),1),(0,noise(.6,2500,9000,4),.25)),.6)
save('slow',mix(.55,(0,tone(N(58),.2,3,(1,.6,.4)),1),(.2,tone(N(52),.35,3,(1,.6,.4)),1)),.5)
save('roll',mix(1.0,*[(k*.045,env(noise(.06,120,1800,7)),.25+.75*k/21) for k in range(21)]),.5)
save('third',mix(.5,(0,tone(N(60),.45,4),1),(0,tone(N(64),.45,4),.7),(0,noise(.05,200,2500),.4)),.6)
save('second',mix(.5,(0,tone(N(65),.45,4),1),(0,tone(N(69),.45,4),.7),(0,noise(.05,200,2500),.4)),.65)
ch=lambda at,ns,d,g:[(at,tone(N(n),d,3,(1,.4,.2,.1)),g) for n in ns]
save('win',mix(2.0,*ch(0,[60,64,67],.18,.6),*ch(.14,[60,64,67],.18,.6),*ch(.28,[64,67,72],.22,.7),*ch(.46,[67,72,76,79],1.5,.9),(.46,noise(1.4,4000,12000,5),.3),(.46,tone(N(36),.6,4),.9)),.85)
