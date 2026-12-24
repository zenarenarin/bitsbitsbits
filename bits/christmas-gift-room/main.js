// Plethora Bit · docs and draft upload: https://agent.plethora.studio/v1/agent/start.md
// The Christmas Gift Room, a Plethora Bit. Built from src/ by build.js: edit the sources, not this file.
(function () {
'use strict';
// ---- 00_nacl.js ----
// TweetNaCl 1.0.3 (public domain, https://tweetnacl.js.org), unmodified apart from the
// random source, which is wired to getRandomValues below. Used to seal direct gifts.
const nacl = (() => {
const box = {};
!function(i){"use strict";var v=function(r){var t,n=new Float64Array(16);if(r)for(t=0;t<r.length;t++)n[t]=r[t];return n},h=function(){throw new Error("no PRNG")},o=new Uint8Array(16),n=new Uint8Array(32);n[0]=9;var s=v(),u=v([1]),p=v([56129,1]),c=v([30883,4953,19914,30187,55467,16705,2637,112,59544,30585,16505,36039,65139,11119,27886,20995]),y=v([61785,9906,39828,60374,45398,33411,5274,224,53552,61171,33010,6542,64743,22239,55772,9222]),e=v([54554,36645,11616,51542,42930,38181,51040,26924,56412,64982,57905,49316,21502,52590,14035,8553]),a=v([26200,26214,26214,26214,26214,26214,26214,26214,26214,26214,26214,26214,26214,26214,26214,26214]),l=v([41136,18958,6951,50414,58488,44335,6150,12099,55207,15867,153,11085,57099,20417,9344,11139]);function f(r,t,n,e){r[t]=n>>24&255,r[t+1]=n>>16&255,r[t+2]=n>>8&255,r[t+3]=255&n,r[t+4]=e>>24&255,r[t+5]=e>>16&255,r[t+6]=e>>8&255,r[t+7]=255&e}function w(r,t,n,e,o){var i,h=0;for(i=0;i<o;i++)h|=r[t+i]^n[e+i];return(1&h-1>>>8)-1}function b(r,t,n,e){return w(r,t,n,e,16)}function g(r,t,n,e){return w(r,t,n,e,32)}function A(r,t,n,e){!function(r,t,n,e){for(var o,i=255&e[0]|(255&e[1])<<8|(255&e[2])<<16|(255&e[3])<<24,h=255&n[0]|(255&n[1])<<8|(255&n[2])<<16|(255&n[3])<<24,a=255&n[4]|(255&n[5])<<8|(255&n[6])<<16|(255&n[7])<<24,f=255&n[8]|(255&n[9])<<8|(255&n[10])<<16|(255&n[11])<<24,s=255&n[12]|(255&n[13])<<8|(255&n[14])<<16|(255&n[15])<<24,u=255&e[4]|(255&e[5])<<8|(255&e[6])<<16|(255&e[7])<<24,c=255&t[0]|(255&t[1])<<8|(255&t[2])<<16|(255&t[3])<<24,y=255&t[4]|(255&t[5])<<8|(255&t[6])<<16|(255&t[7])<<24,l=255&t[8]|(255&t[9])<<8|(255&t[10])<<16|(255&t[11])<<24,w=255&t[12]|(255&t[13])<<8|(255&t[14])<<16|(255&t[15])<<24,v=255&e[8]|(255&e[9])<<8|(255&e[10])<<16|(255&e[11])<<24,p=255&n[16]|(255&n[17])<<8|(255&n[18])<<16|(255&n[19])<<24,b=255&n[20]|(255&n[21])<<8|(255&n[22])<<16|(255&n[23])<<24,g=255&n[24]|(255&n[25])<<8|(255&n[26])<<16|(255&n[27])<<24,A=255&n[28]|(255&n[29])<<8|(255&n[30])<<16|(255&n[31])<<24,_=255&e[12]|(255&e[13])<<8|(255&e[14])<<16|(255&e[15])<<24,U=i,d=h,E=a,x=f,M=s,m=u,B=c,S=y,k=l,K=w,Y=v,L=p,T=b,z=g,R=A,P=_,N=0;N<20;N+=2)U^=(o=(T^=(o=(k^=(o=(M^=(o=U+T|0)<<7|o>>>25)+U|0)<<9|o>>>23)+M|0)<<13|o>>>19)+k|0)<<18|o>>>14,m^=(o=(d^=(o=(z^=(o=(K^=(o=m+d|0)<<7|o>>>25)+m|0)<<9|o>>>23)+K|0)<<13|o>>>19)+z|0)<<18|o>>>14,Y^=(o=(B^=(o=(E^=(o=(R^=(o=Y+B|0)<<7|o>>>25)+Y|0)<<9|o>>>23)+R|0)<<13|o>>>19)+E|0)<<18|o>>>14,P^=(o=(L^=(o=(S^=(o=(x^=(o=P+L|0)<<7|o>>>25)+P|0)<<9|o>>>23)+x|0)<<13|o>>>19)+S|0)<<18|o>>>14,U^=(o=(x^=(o=(E^=(o=(d^=(o=U+x|0)<<7|o>>>25)+U|0)<<9|o>>>23)+d|0)<<13|o>>>19)+E|0)<<18|o>>>14,m^=(o=(M^=(o=(S^=(o=(B^=(o=m+M|0)<<7|o>>>25)+m|0)<<9|o>>>23)+B|0)<<13|o>>>19)+S|0)<<18|o>>>14,Y^=(o=(K^=(o=(k^=(o=(L^=(o=Y+K|0)<<7|o>>>25)+Y|0)<<9|o>>>23)+L|0)<<13|o>>>19)+k|0)<<18|o>>>14,P^=(o=(R^=(o=(z^=(o=(T^=(o=P+R|0)<<7|o>>>25)+P|0)<<9|o>>>23)+T|0)<<13|o>>>19)+z|0)<<18|o>>>14;U=U+i|0,d=d+h|0,E=E+a|0,x=x+f|0,M=M+s|0,m=m+u|0,B=B+c|0,S=S+y|0,k=k+l|0,K=K+w|0,Y=Y+v|0,L=L+p|0,T=T+b|0,z=z+g|0,R=R+A|0,P=P+_|0,r[0]=U>>>0&255,r[1]=U>>>8&255,r[2]=U>>>16&255,r[3]=U>>>24&255,r[4]=d>>>0&255,r[5]=d>>>8&255,r[6]=d>>>16&255,r[7]=d>>>24&255,r[8]=E>>>0&255,r[9]=E>>>8&255,r[10]=E>>>16&255,r[11]=E>>>24&255,r[12]=x>>>0&255,r[13]=x>>>8&255,r[14]=x>>>16&255,r[15]=x>>>24&255,r[16]=M>>>0&255,r[17]=M>>>8&255,r[18]=M>>>16&255,r[19]=M>>>24&255,r[20]=m>>>0&255,r[21]=m>>>8&255,r[22]=m>>>16&255,r[23]=m>>>24&255,r[24]=B>>>0&255,r[25]=B>>>8&255,r[26]=B>>>16&255,r[27]=B>>>24&255,r[28]=S>>>0&255,r[29]=S>>>8&255,r[30]=S>>>16&255,r[31]=S>>>24&255,r[32]=k>>>0&255,r[33]=k>>>8&255,r[34]=k>>>16&255,r[35]=k>>>24&255,r[36]=K>>>0&255,r[37]=K>>>8&255,r[38]=K>>>16&255,r[39]=K>>>24&255,r[40]=Y>>>0&255,r[41]=Y>>>8&255,r[42]=Y>>>16&255,r[43]=Y>>>24&255,r[44]=L>>>0&255,r[45]=L>>>8&255,r[46]=L>>>16&255,r[47]=L>>>24&255,r[48]=T>>>0&255,r[49]=T>>>8&255,r[50]=T>>>16&255,r[51]=T>>>24&255,r[52]=z>>>0&255,r[53]=z>>>8&255,r[54]=z>>>16&255,r[55]=z>>>24&255,r[56]=R>>>0&255,r[57]=R>>>8&255,r[58]=R>>>16&255,r[59]=R>>>24&255,r[60]=P>>>0&255,r[61]=P>>>8&255,r[62]=P>>>16&255,r[63]=P>>>24&255}(r,t,n,e)}function _(r,t,n,e){!function(r,t,n,e){for(var o,i=255&e[0]|(255&e[1])<<8|(255&e[2])<<16|(255&e[3])<<24,h=255&n[0]|(255&n[1])<<8|(255&n[2])<<16|(255&n[3])<<24,a=255&n[4]|(255&n[5])<<8|(255&n[6])<<16|(255&n[7])<<24,f=255&n[8]|(255&n[9])<<8|(255&n[10])<<16|(255&n[11])<<24,s=255&n[12]|(255&n[13])<<8|(255&n[14])<<16|(255&n[15])<<24,u=255&e[4]|(255&e[5])<<8|(255&e[6])<<16|(255&e[7])<<24,c=255&t[0]|(255&t[1])<<8|(255&t[2])<<16|(255&t[3])<<24,y=255&t[4]|(255&t[5])<<8|(255&t[6])<<16|(255&t[7])<<24,l=255&t[8]|(255&t[9])<<8|(255&t[10])<<16|(255&t[11])<<24,w=255&t[12]|(255&t[13])<<8|(255&t[14])<<16|(255&t[15])<<24,v=255&e[8]|(255&e[9])<<8|(255&e[10])<<16|(255&e[11])<<24,p=255&n[16]|(255&n[17])<<8|(255&n[18])<<16|(255&n[19])<<24,b=255&n[20]|(255&n[21])<<8|(255&n[22])<<16|(255&n[23])<<24,g=255&n[24]|(255&n[25])<<8|(255&n[26])<<16|(255&n[27])<<24,A=255&n[28]|(255&n[29])<<8|(255&n[30])<<16|(255&n[31])<<24,_=255&e[12]|(255&e[13])<<8|(255&e[14])<<16|(255&e[15])<<24,U=0;U<20;U+=2)i^=(o=(b^=(o=(l^=(o=(s^=(o=i+b|0)<<7|o>>>25)+i|0)<<9|o>>>23)+s|0)<<13|o>>>19)+l|0)<<18|o>>>14,u^=(o=(h^=(o=(g^=(o=(w^=(o=u+h|0)<<7|o>>>25)+u|0)<<9|o>>>23)+w|0)<<13|o>>>19)+g|0)<<18|o>>>14,v^=(o=(c^=(o=(a^=(o=(A^=(o=v+c|0)<<7|o>>>25)+v|0)<<9|o>>>23)+A|0)<<13|o>>>19)+a|0)<<18|o>>>14,_^=(o=(p^=(o=(y^=(o=(f^=(o=_+p|0)<<7|o>>>25)+_|0)<<9|o>>>23)+f|0)<<13|o>>>19)+y|0)<<18|o>>>14,i^=(o=(f^=(o=(a^=(o=(h^=(o=i+f|0)<<7|o>>>25)+i|0)<<9|o>>>23)+h|0)<<13|o>>>19)+a|0)<<18|o>>>14,u^=(o=(s^=(o=(y^=(o=(c^=(o=u+s|0)<<7|o>>>25)+u|0)<<9|o>>>23)+c|0)<<13|o>>>19)+y|0)<<18|o>>>14,v^=(o=(w^=(o=(l^=(o=(p^=(o=v+w|0)<<7|o>>>25)+v|0)<<9|o>>>23)+p|0)<<13|o>>>19)+l|0)<<18|o>>>14,_^=(o=(A^=(o=(g^=(o=(b^=(o=_+A|0)<<7|o>>>25)+_|0)<<9|o>>>23)+b|0)<<13|o>>>19)+g|0)<<18|o>>>14;r[0]=i>>>0&255,r[1]=i>>>8&255,r[2]=i>>>16&255,r[3]=i>>>24&255,r[4]=u>>>0&255,r[5]=u>>>8&255,r[6]=u>>>16&255,r[7]=u>>>24&255,r[8]=v>>>0&255,r[9]=v>>>8&255,r[10]=v>>>16&255,r[11]=v>>>24&255,r[12]=_>>>0&255,r[13]=_>>>8&255,r[14]=_>>>16&255,r[15]=_>>>24&255,r[16]=c>>>0&255,r[17]=c>>>8&255,r[18]=c>>>16&255,r[19]=c>>>24&255,r[20]=y>>>0&255,r[21]=y>>>8&255,r[22]=y>>>16&255,r[23]=y>>>24&255,r[24]=l>>>0&255,r[25]=l>>>8&255,r[26]=l>>>16&255,r[27]=l>>>24&255,r[28]=w>>>0&255,r[29]=w>>>8&255,r[30]=w>>>16&255,r[31]=w>>>24&255}(r,t,n,e)}var U=new Uint8Array([101,120,112,97,110,100,32,51,50,45,98,121,116,101,32,107]);function d(r,t,n,e,o,i,h){var a,f,s=new Uint8Array(16),u=new Uint8Array(64);for(f=0;f<16;f++)s[f]=0;for(f=0;f<8;f++)s[f]=i[f];for(;64<=o;){for(A(u,s,h,U),f=0;f<64;f++)r[t+f]=n[e+f]^u[f];for(a=1,f=8;f<16;f++)a=a+(255&s[f])|0,s[f]=255&a,a>>>=8;o-=64,t+=64,e+=64}if(0<o)for(A(u,s,h,U),f=0;f<o;f++)r[t+f]=n[e+f]^u[f];return 0}function E(r,t,n,e,o){var i,h,a=new Uint8Array(16),f=new Uint8Array(64);for(h=0;h<16;h++)a[h]=0;for(h=0;h<8;h++)a[h]=e[h];for(;64<=n;){for(A(f,a,o,U),h=0;h<64;h++)r[t+h]=f[h];for(i=1,h=8;h<16;h++)i=i+(255&a[h])|0,a[h]=255&i,i>>>=8;n-=64,t+=64}if(0<n)for(A(f,a,o,U),h=0;h<n;h++)r[t+h]=f[h];return 0}function x(r,t,n,e,o){var i=new Uint8Array(32);_(i,e,o,U);for(var h=new Uint8Array(8),a=0;a<8;a++)h[a]=e[a+16];return E(r,t,n,h,i)}function M(r,t,n,e,o,i,h){var a=new Uint8Array(32);_(a,i,h,U);for(var f=new Uint8Array(8),s=0;s<8;s++)f[s]=i[s+16];return d(r,t,n,e,o,f,a)}var m=function(r){var t,n,e,o,i,h,a,f;this.buffer=new Uint8Array(16),this.r=new Uint16Array(10),this.h=new Uint16Array(10),this.pad=new Uint16Array(8),this.leftover=0,t=255&r[this.fin=0]|(255&r[1])<<8,this.r[0]=8191&t,n=255&r[2]|(255&r[3])<<8,this.r[1]=8191&(t>>>13|n<<3),e=255&r[4]|(255&r[5])<<8,this.r[2]=7939&(n>>>10|e<<6),o=255&r[6]|(255&r[7])<<8,this.r[3]=8191&(e>>>7|o<<9),i=255&r[8]|(255&r[9])<<8,this.r[4]=255&(o>>>4|i<<12),this.r[5]=i>>>1&8190,h=255&r[10]|(255&r[11])<<8,this.r[6]=8191&(i>>>14|h<<2),a=255&r[12]|(255&r[13])<<8,this.r[7]=8065&(h>>>11|a<<5),f=255&r[14]|(255&r[15])<<8,this.r[8]=8191&(a>>>8|f<<8),this.r[9]=f>>>5&127,this.pad[0]=255&r[16]|(255&r[17])<<8,this.pad[1]=255&r[18]|(255&r[19])<<8,this.pad[2]=255&r[20]|(255&r[21])<<8,this.pad[3]=255&r[22]|(255&r[23])<<8,this.pad[4]=255&r[24]|(255&r[25])<<8,this.pad[5]=255&r[26]|(255&r[27])<<8,this.pad[6]=255&r[28]|(255&r[29])<<8,this.pad[7]=255&r[30]|(255&r[31])<<8};function B(r,t,n,e,o,i){var h=new m(i);return h.update(n,e,o),h.finish(r,t),0}function S(r,t,n,e,o,i){var h=new Uint8Array(16);return B(h,0,n,e,o,i),b(r,t,h,0)}function k(r,t,n,e,o){var i;if(n<32)return-1;for(M(r,0,t,0,n,e,o),B(r,16,r,32,n-32,r),i=0;i<16;i++)r[i]=0;return 0}function K(r,t,n,e,o){var i,h=new Uint8Array(32);if(n<32)return-1;if(x(h,0,32,e,o),0!==S(t,16,t,32,n-32,h))return-1;for(M(r,0,t,0,n,e,o),i=0;i<32;i++)r[i]=0;return 0}function Y(r,t){var n;for(n=0;n<16;n++)r[n]=0|t[n]}function L(r){var t,n,e=1;for(t=0;t<16;t++)n=r[t]+e+65535,e=Math.floor(n/65536),r[t]=n-65536*e;r[0]+=e-1+37*(e-1)}function T(r,t,n){for(var e,o=~(n-1),i=0;i<16;i++)e=o&(r[i]^t[i]),r[i]^=e,t[i]^=e}function z(r,t){var n,e,o,i=v(),h=v();for(n=0;n<16;n++)h[n]=t[n];for(L(h),L(h),L(h),e=0;e<2;e++){for(i[0]=h[0]-65517,n=1;n<15;n++)i[n]=h[n]-65535-(i[n-1]>>16&1),i[n-1]&=65535;i[15]=h[15]-32767-(i[14]>>16&1),o=i[15]>>16&1,i[14]&=65535,T(h,i,1-o)}for(n=0;n<16;n++)r[2*n]=255&h[n],r[2*n+1]=h[n]>>8}function R(r,t){var n=new Uint8Array(32),e=new Uint8Array(32);return z(n,r),z(e,t),g(n,0,e,0)}function P(r){var t=new Uint8Array(32);return z(t,r),1&t[0]}function N(r,t){var n;for(n=0;n<16;n++)r[n]=t[2*n]+(t[2*n+1]<<8);r[15]&=32767}function O(r,t,n){for(var e=0;e<16;e++)r[e]=t[e]+n[e]}function C(r,t,n){for(var e=0;e<16;e++)r[e]=t[e]-n[e]}function F(r,t,n){var e,o,i=0,h=0,a=0,f=0,s=0,u=0,c=0,y=0,l=0,w=0,v=0,p=0,b=0,g=0,A=0,_=0,U=0,d=0,E=0,x=0,M=0,m=0,B=0,S=0,k=0,K=0,Y=0,L=0,T=0,z=0,R=0,P=n[0],N=n[1],O=n[2],C=n[3],F=n[4],I=n[5],Z=n[6],G=n[7],q=n[8],D=n[9],V=n[10],X=n[11],j=n[12],H=n[13],J=n[14],Q=n[15];i+=(e=t[0])*P,h+=e*N,a+=e*O,f+=e*C,s+=e*F,u+=e*I,c+=e*Z,y+=e*G,l+=e*q,w+=e*D,v+=e*V,p+=e*X,b+=e*j,g+=e*H,A+=e*J,_+=e*Q,h+=(e=t[1])*P,a+=e*N,f+=e*O,s+=e*C,u+=e*F,c+=e*I,y+=e*Z,l+=e*G,w+=e*q,v+=e*D,p+=e*V,b+=e*X,g+=e*j,A+=e*H,_+=e*J,U+=e*Q,a+=(e=t[2])*P,f+=e*N,s+=e*O,u+=e*C,c+=e*F,y+=e*I,l+=e*Z,w+=e*G,v+=e*q,p+=e*D,b+=e*V,g+=e*X,A+=e*j,_+=e*H,U+=e*J,d+=e*Q,f+=(e=t[3])*P,s+=e*N,u+=e*O,c+=e*C,y+=e*F,l+=e*I,w+=e*Z,v+=e*G,p+=e*q,b+=e*D,g+=e*V,A+=e*X,_+=e*j,U+=e*H,d+=e*J,E+=e*Q,s+=(e=t[4])*P,u+=e*N,c+=e*O,y+=e*C,l+=e*F,w+=e*I,v+=e*Z,p+=e*G,b+=e*q,g+=e*D,A+=e*V,_+=e*X,U+=e*j,d+=e*H,E+=e*J,x+=e*Q,u+=(e=t[5])*P,c+=e*N,y+=e*O,l+=e*C,w+=e*F,v+=e*I,p+=e*Z,b+=e*G,g+=e*q,A+=e*D,_+=e*V,U+=e*X,d+=e*j,E+=e*H,x+=e*J,M+=e*Q,c+=(e=t[6])*P,y+=e*N,l+=e*O,w+=e*C,v+=e*F,p+=e*I,b+=e*Z,g+=e*G,A+=e*q,_+=e*D,U+=e*V,d+=e*X,E+=e*j,x+=e*H,M+=e*J,m+=e*Q,y+=(e=t[7])*P,l+=e*N,w+=e*O,v+=e*C,p+=e*F,b+=e*I,g+=e*Z,A+=e*G,_+=e*q,U+=e*D,d+=e*V,E+=e*X,x+=e*j,M+=e*H,m+=e*J,B+=e*Q,l+=(e=t[8])*P,w+=e*N,v+=e*O,p+=e*C,b+=e*F,g+=e*I,A+=e*Z,_+=e*G,U+=e*q,d+=e*D,E+=e*V,x+=e*X,M+=e*j,m+=e*H,B+=e*J,S+=e*Q,w+=(e=t[9])*P,v+=e*N,p+=e*O,b+=e*C,g+=e*F,A+=e*I,_+=e*Z,U+=e*G,d+=e*q,E+=e*D,x+=e*V,M+=e*X,m+=e*j,B+=e*H,S+=e*J,k+=e*Q,v+=(e=t[10])*P,p+=e*N,b+=e*O,g+=e*C,A+=e*F,_+=e*I,U+=e*Z,d+=e*G,E+=e*q,x+=e*D,M+=e*V,m+=e*X,B+=e*j,S+=e*H,k+=e*J,K+=e*Q,p+=(e=t[11])*P,b+=e*N,g+=e*O,A+=e*C,_+=e*F,U+=e*I,d+=e*Z,E+=e*G,x+=e*q,M+=e*D,m+=e*V,B+=e*X,S+=e*j,k+=e*H,K+=e*J,Y+=e*Q,b+=(e=t[12])*P,g+=e*N,A+=e*O,_+=e*C,U+=e*F,d+=e*I,E+=e*Z,x+=e*G,M+=e*q,m+=e*D,B+=e*V,S+=e*X,k+=e*j,K+=e*H,Y+=e*J,L+=e*Q,g+=(e=t[13])*P,A+=e*N,_+=e*O,U+=e*C,d+=e*F,E+=e*I,x+=e*Z,M+=e*G,m+=e*q,B+=e*D,S+=e*V,k+=e*X,K+=e*j,Y+=e*H,L+=e*J,T+=e*Q,A+=(e=t[14])*P,_+=e*N,U+=e*O,d+=e*C,E+=e*F,x+=e*I,M+=e*Z,m+=e*G,B+=e*q,S+=e*D,k+=e*V,K+=e*X,Y+=e*j,L+=e*H,T+=e*J,z+=e*Q,_+=(e=t[15])*P,h+=38*(d+=e*O),a+=38*(E+=e*C),f+=38*(x+=e*F),s+=38*(M+=e*I),u+=38*(m+=e*Z),c+=38*(B+=e*G),y+=38*(S+=e*q),l+=38*(k+=e*D),w+=38*(K+=e*V),v+=38*(Y+=e*X),p+=38*(L+=e*j),b+=38*(T+=e*H),g+=38*(z+=e*J),A+=38*(R+=e*Q),i=(e=(i+=38*(U+=e*N))+(o=1)+65535)-65536*(o=Math.floor(e/65536)),h=(e=h+o+65535)-65536*(o=Math.floor(e/65536)),a=(e=a+o+65535)-65536*(o=Math.floor(e/65536)),f=(e=f+o+65535)-65536*(o=Math.floor(e/65536)),s=(e=s+o+65535)-65536*(o=Math.floor(e/65536)),u=(e=u+o+65535)-65536*(o=Math.floor(e/65536)),c=(e=c+o+65535)-65536*(o=Math.floor(e/65536)),y=(e=y+o+65535)-65536*(o=Math.floor(e/65536)),l=(e=l+o+65535)-65536*(o=Math.floor(e/65536)),w=(e=w+o+65535)-65536*(o=Math.floor(e/65536)),v=(e=v+o+65535)-65536*(o=Math.floor(e/65536)),p=(e=p+o+65535)-65536*(o=Math.floor(e/65536)),b=(e=b+o+65535)-65536*(o=Math.floor(e/65536)),g=(e=g+o+65535)-65536*(o=Math.floor(e/65536)),A=(e=A+o+65535)-65536*(o=Math.floor(e/65536)),_=(e=_+o+65535)-65536*(o=Math.floor(e/65536)),i=(e=(i+=o-1+37*(o-1))+(o=1)+65535)-65536*(o=Math.floor(e/65536)),h=(e=h+o+65535)-65536*(o=Math.floor(e/65536)),a=(e=a+o+65535)-65536*(o=Math.floor(e/65536)),f=(e=f+o+65535)-65536*(o=Math.floor(e/65536)),s=(e=s+o+65535)-65536*(o=Math.floor(e/65536)),u=(e=u+o+65535)-65536*(o=Math.floor(e/65536)),c=(e=c+o+65535)-65536*(o=Math.floor(e/65536)),y=(e=y+o+65535)-65536*(o=Math.floor(e/65536)),l=(e=l+o+65535)-65536*(o=Math.floor(e/65536)),w=(e=w+o+65535)-65536*(o=Math.floor(e/65536)),v=(e=v+o+65535)-65536*(o=Math.floor(e/65536)),p=(e=p+o+65535)-65536*(o=Math.floor(e/65536)),b=(e=b+o+65535)-65536*(o=Math.floor(e/65536)),g=(e=g+o+65535)-65536*(o=Math.floor(e/65536)),A=(e=A+o+65535)-65536*(o=Math.floor(e/65536)),_=(e=_+o+65535)-65536*(o=Math.floor(e/65536)),i+=o-1+37*(o-1),r[0]=i,r[1]=h,r[2]=a,r[3]=f,r[4]=s,r[5]=u,r[6]=c,r[7]=y,r[8]=l,r[9]=w,r[10]=v,r[11]=p,r[12]=b,r[13]=g,r[14]=A,r[15]=_}function I(r,t){F(r,t,t)}function Z(r,t){var n,e=v();for(n=0;n<16;n++)e[n]=t[n];for(n=253;0<=n;n--)I(e,e),2!==n&&4!==n&&F(e,e,t);for(n=0;n<16;n++)r[n]=e[n]}function G(r,t){var n,e=v();for(n=0;n<16;n++)e[n]=t[n];for(n=250;0<=n;n--)I(e,e),1!==n&&F(e,e,t);for(n=0;n<16;n++)r[n]=e[n]}function q(r,t,n){var e,o,i=new Uint8Array(32),h=new Float64Array(80),a=v(),f=v(),s=v(),u=v(),c=v(),y=v();for(o=0;o<31;o++)i[o]=t[o];for(i[31]=127&t[31]|64,i[0]&=248,N(h,n),o=0;o<16;o++)f[o]=h[o],u[o]=a[o]=s[o]=0;for(a[0]=u[0]=1,o=254;0<=o;--o)T(a,f,e=i[o>>>3]>>>(7&o)&1),T(s,u,e),O(c,a,s),C(a,a,s),O(s,f,u),C(f,f,u),I(u,c),I(y,a),F(a,s,a),F(s,f,c),O(c,a,s),C(a,a,s),I(f,a),C(s,u,y),F(a,s,p),O(a,a,u),F(s,s,a),F(a,u,y),F(u,f,h),I(f,c),T(a,f,e),T(s,u,e);for(o=0;o<16;o++)h[o+16]=a[o],h[o+32]=s[o],h[o+48]=f[o],h[o+64]=u[o];var l=h.subarray(32),w=h.subarray(16);return Z(l,l),F(w,w,l),z(r,w),0}function D(r,t){return q(r,t,n)}function V(r,t){return h(t,32),D(r,t)}function X(r,t,n){var e=new Uint8Array(32);return q(e,n,t),_(r,o,e,U)}m.prototype.blocks=function(r,t,n){for(var e,o,i,h,a,f,s,u,c,y,l,w,v,p,b,g,A,_,U,d=this.fin?0:2048,E=this.h[0],x=this.h[1],M=this.h[2],m=this.h[3],B=this.h[4],S=this.h[5],k=this.h[6],K=this.h[7],Y=this.h[8],L=this.h[9],T=this.r[0],z=this.r[1],R=this.r[2],P=this.r[3],N=this.r[4],O=this.r[5],C=this.r[6],F=this.r[7],I=this.r[8],Z=this.r[9];16<=n;)y=c=0,y+=(E+=8191&(e=255&r[t+0]|(255&r[t+1])<<8))*T,y+=(x+=8191&(e>>>13|(o=255&r[t+2]|(255&r[t+3])<<8)<<3))*(5*Z),y+=(M+=8191&(o>>>10|(i=255&r[t+4]|(255&r[t+5])<<8)<<6))*(5*I),y+=(m+=8191&(i>>>7|(h=255&r[t+6]|(255&r[t+7])<<8)<<9))*(5*F),c=(y+=(B+=8191&(h>>>4|(a=255&r[t+8]|(255&r[t+9])<<8)<<12))*(5*C))>>>13,y&=8191,y+=(S+=a>>>1&8191)*(5*O),y+=(k+=8191&(a>>>14|(f=255&r[t+10]|(255&r[t+11])<<8)<<2))*(5*N),y+=(K+=8191&(f>>>11|(s=255&r[t+12]|(255&r[t+13])<<8)<<5))*(5*P),y+=(Y+=8191&(s>>>8|(u=255&r[t+14]|(255&r[t+15])<<8)<<8))*(5*R),l=c+=(y+=(L+=u>>>5|d)*(5*z))>>>13,l+=E*z,l+=x*T,l+=M*(5*Z),l+=m*(5*I),c=(l+=B*(5*F))>>>13,l&=8191,l+=S*(5*C),l+=k*(5*O),l+=K*(5*N),l+=Y*(5*P),c+=(l+=L*(5*R))>>>13,l&=8191,w=c,w+=E*R,w+=x*z,w+=M*T,w+=m*(5*Z),c=(w+=B*(5*I))>>>13,w&=8191,w+=S*(5*F),w+=k*(5*C),w+=K*(5*O),w+=Y*(5*N),v=c+=(w+=L*(5*P))>>>13,v+=E*P,v+=x*R,v+=M*z,v+=m*T,c=(v+=B*(5*Z))>>>13,v&=8191,v+=S*(5*I),v+=k*(5*F),v+=K*(5*C),v+=Y*(5*O),p=c+=(v+=L*(5*N))>>>13,p+=E*N,p+=x*P,p+=M*R,p+=m*z,c=(p+=B*T)>>>13,p&=8191,p+=S*(5*Z),p+=k*(5*I),p+=K*(5*F),p+=Y*(5*C),b=c+=(p+=L*(5*O))>>>13,b+=E*O,b+=x*N,b+=M*P,b+=m*R,c=(b+=B*z)>>>13,b&=8191,b+=S*T,b+=k*(5*Z),b+=K*(5*I),b+=Y*(5*F),g=c+=(b+=L*(5*C))>>>13,g+=E*C,g+=x*O,g+=M*N,g+=m*P,c=(g+=B*R)>>>13,g&=8191,g+=S*z,g+=k*T,g+=K*(5*Z),g+=Y*(5*I),A=c+=(g+=L*(5*F))>>>13,A+=E*F,A+=x*C,A+=M*O,A+=m*N,c=(A+=B*P)>>>13,A&=8191,A+=S*R,A+=k*z,A+=K*T,A+=Y*(5*Z),_=c+=(A+=L*(5*I))>>>13,_+=E*I,_+=x*F,_+=M*C,_+=m*O,c=(_+=B*N)>>>13,_&=8191,_+=S*P,_+=k*R,_+=K*z,_+=Y*T,U=c+=(_+=L*(5*Z))>>>13,U+=E*Z,U+=x*I,U+=M*F,U+=m*C,c=(U+=B*O)>>>13,U&=8191,U+=S*N,U+=k*P,U+=K*R,U+=Y*z,E=y=8191&(c=(c=((c+=(U+=L*T)>>>13)<<2)+c|0)+(y&=8191)|0),x=l+=c>>>=13,M=w&=8191,m=v&=8191,B=p&=8191,S=b&=8191,k=g&=8191,K=A&=8191,Y=_&=8191,L=U&=8191,t+=16,n-=16;this.h[0]=E,this.h[1]=x,this.h[2]=M,this.h[3]=m,this.h[4]=B,this.h[5]=S,this.h[6]=k,this.h[7]=K,this.h[8]=Y,this.h[9]=L},m.prototype.finish=function(r,t){var n,e,o,i,h=new Uint16Array(10);if(this.leftover){for(i=this.leftover,this.buffer[i++]=1;i<16;i++)this.buffer[i]=0;this.fin=1,this.blocks(this.buffer,0,16)}for(n=this.h[1]>>>13,this.h[1]&=8191,i=2;i<10;i++)this.h[i]+=n,n=this.h[i]>>>13,this.h[i]&=8191;for(this.h[0]+=5*n,n=this.h[0]>>>13,this.h[0]&=8191,this.h[1]+=n,n=this.h[1]>>>13,this.h[1]&=8191,this.h[2]+=n,h[0]=this.h[0]+5,n=h[0]>>>13,h[0]&=8191,i=1;i<10;i++)h[i]=this.h[i]+n,n=h[i]>>>13,h[i]&=8191;for(h[9]-=8192,e=(1^n)-1,i=0;i<10;i++)h[i]&=e;for(e=~e,i=0;i<10;i++)this.h[i]=this.h[i]&e|h[i];for(this.h[0]=65535&(this.h[0]|this.h[1]<<13),this.h[1]=65535&(this.h[1]>>>3|this.h[2]<<10),this.h[2]=65535&(this.h[2]>>>6|this.h[3]<<7),this.h[3]=65535&(this.h[3]>>>9|this.h[4]<<4),this.h[4]=65535&(this.h[4]>>>12|this.h[5]<<1|this.h[6]<<14),this.h[5]=65535&(this.h[6]>>>2|this.h[7]<<11),this.h[6]=65535&(this.h[7]>>>5|this.h[8]<<8),this.h[7]=65535&(this.h[8]>>>8|this.h[9]<<5),o=this.h[0]+this.pad[0],this.h[0]=65535&o,i=1;i<8;i++)o=(this.h[i]+this.pad[i]|0)+(o>>>16)|0,this.h[i]=65535&o;r[t+0]=this.h[0]>>>0&255,r[t+1]=this.h[0]>>>8&255,r[t+2]=this.h[1]>>>0&255,r[t+3]=this.h[1]>>>8&255,r[t+4]=this.h[2]>>>0&255,r[t+5]=this.h[2]>>>8&255,r[t+6]=this.h[3]>>>0&255,r[t+7]=this.h[3]>>>8&255,r[t+8]=this.h[4]>>>0&255,r[t+9]=this.h[4]>>>8&255,r[t+10]=this.h[5]>>>0&255,r[t+11]=this.h[5]>>>8&255,r[t+12]=this.h[6]>>>0&255,r[t+13]=this.h[6]>>>8&255,r[t+14]=this.h[7]>>>0&255,r[t+15]=this.h[7]>>>8&255},m.prototype.update=function(r,t,n){var e,o;if(this.leftover){for(n<(o=16-this.leftover)&&(o=n),e=0;e<o;e++)this.buffer[this.leftover+e]=r[t+e];if(n-=o,t+=o,this.leftover+=o,this.leftover<16)return;this.blocks(this.buffer,0,16),this.leftover=0}if(16<=n&&(o=n-n%16,this.blocks(r,t,o),t+=o,n-=o),n){for(e=0;e<n;e++)this.buffer[this.leftover+e]=r[t+e];this.leftover+=n}};var j=k,H=K;var J=[1116352408,3609767458,1899447441,602891725,3049323471,3964484399,3921009573,2173295548,961987163,4081628472,1508970993,3053834265,2453635748,2937671579,2870763221,3664609560,3624381080,2734883394,310598401,1164996542,607225278,1323610764,1426881987,3590304994,1925078388,4068182383,2162078206,991336113,2614888103,633803317,3248222580,3479774868,3835390401,2666613458,4022224774,944711139,264347078,2341262773,604807628,2007800933,770255983,1495990901,1249150122,1856431235,1555081692,3175218132,1996064986,2198950837,2554220882,3999719339,2821834349,766784016,2952996808,2566594879,3210313671,3203337956,3336571891,1034457026,3584528711,2466948901,113926993,3758326383,338241895,168717936,666307205,1188179964,773529912,1546045734,1294757372,1522805485,1396182291,2643833823,1695183700,2343527390,1986661051,1014477480,2177026350,1206759142,2456956037,344077627,2730485921,1290863460,2820302411,3158454273,3259730800,3505952657,3345764771,106217008,3516065817,3606008344,3600352804,1432725776,4094571909,1467031594,275423344,851169720,430227734,3100823752,506948616,1363258195,659060556,3750685593,883997877,3785050280,958139571,3318307427,1322822218,3812723403,1537002063,2003034995,1747873779,3602036899,1955562222,1575990012,2024104815,1125592928,2227730452,2716904306,2361852424,442776044,2428436474,593698344,2756734187,3733110249,3204031479,2999351573,3329325298,3815920427,3391569614,3928383900,3515267271,566280711,3940187606,3454069534,4118630271,4000239992,116418474,1914138554,174292421,2731055270,289380356,3203993006,460393269,320620315,685471733,587496836,852142971,1086792851,1017036298,365543100,1126000580,2618297676,1288033470,3409855158,1501505948,4234509866,1607167915,987167468,1816402316,1246189591];function Q(r,t,n,e){for(var o,i,h,a,f,s,u,c,y,l,w,v,p,b,g,A,_,U,d,E,x,M,m,B,S=new Int32Array(16),k=new Int32Array(16),K=r[0],Y=r[1],L=r[2],T=r[3],z=r[4],R=r[5],P=r[6],N=r[7],O=t[0],C=t[1],F=t[2],I=t[3],Z=t[4],G=t[5],q=t[6],D=t[7],V=0;128<=e;){for(_=0;_<16;_++)U=8*_+V,S[_]=n[U+0]<<24|n[U+1]<<16|n[U+2]<<8|n[U+3],k[_]=n[U+4]<<24|n[U+5]<<16|n[U+6]<<8|n[U+7];for(_=0;_<80;_++)if(o=Y,i=L,h=T,c=C,y=F,l=I,x=65535&(E=D),M=E>>>16,m=65535&(d=N),B=d>>>16,x+=65535&(E=((w=Z)>>>14|(a=z)<<18)^(Z>>>18|z<<14)^(z>>>9|Z<<23)),M+=E>>>16,m+=65535&(d=(z>>>14|Z<<18)^(z>>>18|Z<<14)^(Z>>>9|z<<23)),B+=d>>>16,x+=65535&(E=Z&(v=G)^~Z&(p=q)),M+=E>>>16,m+=65535&(d=z&(f=R)^~z&(s=P)),B+=d>>>16,d=J[2*_],x+=65535&(E=J[2*_+1]),M+=E>>>16,m+=65535&d,B+=d>>>16,d=S[_%16],M+=(E=k[_%16])>>>16,m+=65535&d,B+=d>>>16,m+=(M+=(x+=65535&E)>>>16)>>>16,x=65535&(E=A=65535&x|M<<16),M=E>>>16,m=65535&(d=g=65535&m|(B+=m>>>16)<<16),B=d>>>16,x+=65535&(E=(O>>>28|K<<4)^(K>>>2|O<<30)^(K>>>7|O<<25)),M+=E>>>16,m+=65535&(d=(K>>>28|O<<4)^(O>>>2|K<<30)^(O>>>7|K<<25)),B+=d>>>16,M+=(E=O&C^O&F^C&F)>>>16,m+=65535&(d=K&Y^K&L^Y&L),B+=d>>>16,u=65535&(m+=(M+=(x+=65535&E)>>>16)>>>16)|(B+=m>>>16)<<16,b=65535&x|M<<16,x=65535&(E=l),M=E>>>16,m=65535&(d=h),B=d>>>16,M+=(E=A)>>>16,m+=65535&(d=g),B+=d>>>16,Y=K,L=o,T=i,z=h=65535&(m+=(M+=(x+=65535&E)>>>16)>>>16)|(B+=m>>>16)<<16,R=a,P=f,N=s,K=u,C=O,F=c,I=y,Z=l=65535&x|M<<16,G=w,q=v,D=p,O=b,_%16==15)for(U=0;U<16;U++)d=S[U],x=65535&(E=k[U]),M=E>>>16,m=65535&d,B=d>>>16,d=S[(U+9)%16],x+=65535&(E=k[(U+9)%16]),M+=E>>>16,m+=65535&d,B+=d>>>16,g=S[(U+1)%16],x+=65535&(E=((A=k[(U+1)%16])>>>1|g<<31)^(A>>>8|g<<24)^(A>>>7|g<<25)),M+=E>>>16,m+=65535&(d=(g>>>1|A<<31)^(g>>>8|A<<24)^g>>>7),B+=d>>>16,g=S[(U+14)%16],M+=(E=((A=k[(U+14)%16])>>>19|g<<13)^(g>>>29|A<<3)^(A>>>6|g<<26))>>>16,m+=65535&(d=(g>>>19|A<<13)^(A>>>29|g<<3)^g>>>6),B+=d>>>16,B+=(m+=(M+=(x+=65535&E)>>>16)>>>16)>>>16,S[U]=65535&m|B<<16,k[U]=65535&x|M<<16;x=65535&(E=O),M=E>>>16,m=65535&(d=K),B=d>>>16,d=r[0],M+=(E=t[0])>>>16,m+=65535&d,B+=d>>>16,B+=(m+=(M+=(x+=65535&E)>>>16)>>>16)>>>16,r[0]=K=65535&m|B<<16,t[0]=O=65535&x|M<<16,x=65535&(E=C),M=E>>>16,m=65535&(d=Y),B=d>>>16,d=r[1],M+=(E=t[1])>>>16,m+=65535&d,B+=d>>>16,B+=(m+=(M+=(x+=65535&E)>>>16)>>>16)>>>16,r[1]=Y=65535&m|B<<16,t[1]=C=65535&x|M<<16,x=65535&(E=F),M=E>>>16,m=65535&(d=L),B=d>>>16,d=r[2],M+=(E=t[2])>>>16,m+=65535&d,B+=d>>>16,B+=(m+=(M+=(x+=65535&E)>>>16)>>>16)>>>16,r[2]=L=65535&m|B<<16,t[2]=F=65535&x|M<<16,x=65535&(E=I),M=E>>>16,m=65535&(d=T),B=d>>>16,d=r[3],M+=(E=t[3])>>>16,m+=65535&d,B+=d>>>16,B+=(m+=(M+=(x+=65535&E)>>>16)>>>16)>>>16,r[3]=T=65535&m|B<<16,t[3]=I=65535&x|M<<16,x=65535&(E=Z),M=E>>>16,m=65535&(d=z),B=d>>>16,d=r[4],M+=(E=t[4])>>>16,m+=65535&d,B+=d>>>16,B+=(m+=(M+=(x+=65535&E)>>>16)>>>16)>>>16,r[4]=z=65535&m|B<<16,t[4]=Z=65535&x|M<<16,x=65535&(E=G),M=E>>>16,m=65535&(d=R),B=d>>>16,d=r[5],M+=(E=t[5])>>>16,m+=65535&d,B+=d>>>16,B+=(m+=(M+=(x+=65535&E)>>>16)>>>16)>>>16,r[5]=R=65535&m|B<<16,t[5]=G=65535&x|M<<16,x=65535&(E=q),M=E>>>16,m=65535&(d=P),B=d>>>16,d=r[6],M+=(E=t[6])>>>16,m+=65535&d,B+=d>>>16,B+=(m+=(M+=(x+=65535&E)>>>16)>>>16)>>>16,r[6]=P=65535&m|B<<16,t[6]=q=65535&x|M<<16,x=65535&(E=D),M=E>>>16,m=65535&(d=N),B=d>>>16,d=r[7],M+=(E=t[7])>>>16,m+=65535&d,B+=d>>>16,B+=(m+=(M+=(x+=65535&E)>>>16)>>>16)>>>16,r[7]=N=65535&m|B<<16,t[7]=D=65535&x|M<<16,V+=128,e-=128}return e}function W(r,t,n){var e,o=new Int32Array(8),i=new Int32Array(8),h=new Uint8Array(256),a=n;for(o[0]=1779033703,o[1]=3144134277,o[2]=1013904242,o[3]=2773480762,o[4]=1359893119,o[5]=2600822924,o[6]=528734635,o[7]=1541459225,i[0]=4089235720,i[1]=2227873595,i[2]=4271175723,i[3]=1595750129,i[4]=2917565137,i[5]=725511199,i[6]=4215389547,i[7]=327033209,Q(o,i,t,n),n%=128,e=0;e<n;e++)h[e]=t[a-n+e];for(h[n]=128,h[(n=256-128*(n<112?1:0))-9]=0,f(h,n-8,a/536870912|0,a<<3),Q(o,i,h,n),e=0;e<8;e++)f(r,8*e,o[e],i[e]);return 0}function $(r,t){var n=v(),e=v(),o=v(),i=v(),h=v(),a=v(),f=v(),s=v(),u=v();C(n,r[1],r[0]),C(u,t[1],t[0]),F(n,n,u),O(e,r[0],r[1]),O(u,t[0],t[1]),F(e,e,u),F(o,r[3],t[3]),F(o,o,y),F(i,r[2],t[2]),O(i,i,i),C(h,e,n),C(a,i,o),O(f,i,o),O(s,e,n),F(r[0],h,a),F(r[1],s,f),F(r[2],f,a),F(r[3],h,s)}function rr(r,t,n){var e;for(e=0;e<4;e++)T(r[e],t[e],n)}function tr(r,t){var n=v(),e=v(),o=v();Z(o,t[2]),F(n,t[0],o),F(e,t[1],o),z(r,e),r[31]^=P(n)<<7}function nr(r,t,n){var e,o;for(Y(r[0],s),Y(r[1],u),Y(r[2],u),Y(r[3],s),o=255;0<=o;--o)rr(r,t,e=n[o/8|0]>>(7&o)&1),$(t,r),$(r,r),rr(r,t,e)}function er(r,t){var n=[v(),v(),v(),v()];Y(n[0],e),Y(n[1],a),Y(n[2],u),F(n[3],e,a),nr(r,n,t)}function or(r,t,n){var e,o=new Uint8Array(64),i=[v(),v(),v(),v()];for(n||h(t,32),W(o,t,32),o[0]&=248,o[31]&=127,o[31]|=64,er(i,o),tr(r,i),e=0;e<32;e++)t[e+32]=r[e];return 0}var ir=new Float64Array([237,211,245,92,26,99,18,88,214,156,247,162,222,249,222,20,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,16]);function hr(r,t){var n,e,o,i;for(e=63;32<=e;--e){for(n=0,o=e-32,i=e-12;o<i;++o)t[o]+=n-16*t[e]*ir[o-(e-32)],n=Math.floor((t[o]+128)/256),t[o]-=256*n;t[o]+=n,t[e]=0}for(o=n=0;o<32;o++)t[o]+=n-(t[31]>>4)*ir[o],n=t[o]>>8,t[o]&=255;for(o=0;o<32;o++)t[o]-=n*ir[o];for(e=0;e<32;e++)t[e+1]+=t[e]>>8,r[e]=255&t[e]}function ar(r){var t,n=new Float64Array(64);for(t=0;t<64;t++)n[t]=r[t];for(t=0;t<64;t++)r[t]=0;hr(r,n)}function fr(r,t,n,e){var o,i,h=new Uint8Array(64),a=new Uint8Array(64),f=new Uint8Array(64),s=new Float64Array(64),u=[v(),v(),v(),v()];W(h,e,32),h[0]&=248,h[31]&=127,h[31]|=64;var c=n+64;for(o=0;o<n;o++)r[64+o]=t[o];for(o=0;o<32;o++)r[32+o]=h[32+o];for(W(f,r.subarray(32),n+32),ar(f),er(u,f),tr(r,u),o=32;o<64;o++)r[o]=e[o];for(W(a,r,n+64),ar(a),o=0;o<64;o++)s[o]=0;for(o=0;o<32;o++)s[o]=f[o];for(o=0;o<32;o++)for(i=0;i<32;i++)s[o+i]+=a[o]*h[i];return hr(r.subarray(32),s),c}function sr(r,t,n,e){var o,i=new Uint8Array(32),h=new Uint8Array(64),a=[v(),v(),v(),v()],f=[v(),v(),v(),v()];if(n<64)return-1;if(function(r,t){var n=v(),e=v(),o=v(),i=v(),h=v(),a=v(),f=v();if(Y(r[2],u),N(r[1],t),I(o,r[1]),F(i,o,c),C(o,o,r[2]),O(i,r[2],i),I(h,i),I(a,h),F(f,a,h),F(n,f,o),F(n,n,i),G(n,n),F(n,n,o),F(n,n,i),F(n,n,i),F(r[0],n,i),I(e,r[0]),F(e,e,i),R(e,o)&&F(r[0],r[0],l),I(e,r[0]),F(e,e,i),R(e,o))return 1;P(r[0])===t[31]>>7&&C(r[0],s,r[0]),F(r[3],r[0],r[1])}(f,e))return-1;for(o=0;o<n;o++)r[o]=t[o];for(o=0;o<32;o++)r[o+32]=e[o];if(W(h,r,n),ar(h),nr(a,f,h),er(f,t.subarray(32)),$(a,f),tr(i,a),n-=64,g(t,0,i,0)){for(o=0;o<n;o++)r[o]=0;return-1}for(o=0;o<n;o++)r[o]=t[o+64];return n}function ur(r,t){if(32!==r.length)throw new Error("bad key size");if(24!==t.length)throw new Error("bad nonce size")}function cr(){for(var r=0;r<arguments.length;r++)if(!(arguments[r]instanceof Uint8Array))throw new TypeError("unexpected type, use Uint8Array")}function yr(r){for(var t=0;t<r.length;t++)r[t]=0}i.lowlevel={crypto_core_hsalsa20:_,crypto_stream_xor:M,crypto_stream:x,crypto_stream_salsa20_xor:d,crypto_stream_salsa20:E,crypto_onetimeauth:B,crypto_onetimeauth_verify:S,crypto_verify_16:b,crypto_verify_32:g,crypto_secretbox:k,crypto_secretbox_open:K,crypto_scalarmult:q,crypto_scalarmult_base:D,crypto_box_beforenm:X,crypto_box_afternm:j,crypto_box:function(r,t,n,e,o,i){var h=new Uint8Array(32);return X(h,o,i),j(r,t,n,e,h)},crypto_box_open:function(r,t,n,e,o,i){var h=new Uint8Array(32);return X(h,o,i),H(r,t,n,e,h)},crypto_box_keypair:V,crypto_hash:W,crypto_sign:fr,crypto_sign_keypair:or,crypto_sign_open:sr,crypto_secretbox_KEYBYTES:32,crypto_secretbox_NONCEBYTES:24,crypto_secretbox_ZEROBYTES:32,crypto_secretbox_BOXZEROBYTES:16,crypto_scalarmult_BYTES:32,crypto_scalarmult_SCALARBYTES:32,crypto_box_PUBLICKEYBYTES:32,crypto_box_SECRETKEYBYTES:32,crypto_box_BEFORENMBYTES:32,crypto_box_NONCEBYTES:24,crypto_box_ZEROBYTES:32,crypto_box_BOXZEROBYTES:16,crypto_sign_BYTES:64,crypto_sign_PUBLICKEYBYTES:32,crypto_sign_SECRETKEYBYTES:64,crypto_sign_SEEDBYTES:32,crypto_hash_BYTES:64,gf:v,D:c,L:ir,pack25519:z,unpack25519:N,M:F,A:O,S:I,Z:C,pow2523:G,add:$,set25519:Y,modL:hr,scalarmult:nr,scalarbase:er},i.randomBytes=function(r){var t=new Uint8Array(r);return h(t,r),t},i.secretbox=function(r,t,n){cr(r,t,n),ur(n,t);for(var e=new Uint8Array(32+r.length),o=new Uint8Array(e.length),i=0;i<r.length;i++)e[i+32]=r[i];return k(o,e,e.length,t,n),o.subarray(16)},i.secretbox.open=function(r,t,n){cr(r,t,n),ur(n,t);for(var e=new Uint8Array(16+r.length),o=new Uint8Array(e.length),i=0;i<r.length;i++)e[i+16]=r[i];return e.length<32||0!==K(o,e,e.length,t,n)?null:o.subarray(32)},i.secretbox.keyLength=32,i.secretbox.nonceLength=24,i.secretbox.overheadLength=16,i.scalarMult=function(r,t){if(cr(r,t),32!==r.length)throw new Error("bad n size");if(32!==t.length)throw new Error("bad p size");var n=new Uint8Array(32);return q(n,r,t),n},i.scalarMult.base=function(r){if(cr(r),32!==r.length)throw new Error("bad n size");var t=new Uint8Array(32);return D(t,r),t},i.scalarMult.scalarLength=32,i.scalarMult.groupElementLength=32,i.box=function(r,t,n,e){var o=i.box.before(n,e);return i.secretbox(r,t,o)},i.box.before=function(r,t){cr(r,t),function(r,t){if(32!==r.length)throw new Error("bad public key size");if(32!==t.length)throw new Error("bad secret key size")}(r,t);var n=new Uint8Array(32);return X(n,r,t),n},i.box.after=i.secretbox,i.box.open=function(r,t,n,e){var o=i.box.before(n,e);return i.secretbox.open(r,t,o)},i.box.open.after=i.secretbox.open,i.box.keyPair=function(){var r=new Uint8Array(32),t=new Uint8Array(32);return V(r,t),{publicKey:r,secretKey:t}},i.box.keyPair.fromSecretKey=function(r){if(cr(r),32!==r.length)throw new Error("bad secret key size");var t=new Uint8Array(32);return D(t,r),{publicKey:t,secretKey:new Uint8Array(r)}},i.box.publicKeyLength=32,i.box.secretKeyLength=32,i.box.sharedKeyLength=32,i.box.nonceLength=24,i.box.overheadLength=i.secretbox.overheadLength,i.sign=function(r,t){if(cr(r,t),64!==t.length)throw new Error("bad secret key size");var n=new Uint8Array(64+r.length);return fr(n,r,r.length,t),n},i.sign.open=function(r,t){if(cr(r,t),32!==t.length)throw new Error("bad public key size");var n=new Uint8Array(r.length),e=sr(n,r,r.length,t);if(e<0)return null;for(var o=new Uint8Array(e),i=0;i<o.length;i++)o[i]=n[i];return o},i.sign.detached=function(r,t){for(var n=i.sign(r,t),e=new Uint8Array(64),o=0;o<e.length;o++)e[o]=n[o];return e},i.sign.detached.verify=function(r,t,n){if(cr(r,t,n),64!==t.length)throw new Error("bad signature size");if(32!==n.length)throw new Error("bad public key size");var e,o=new Uint8Array(64+r.length),i=new Uint8Array(64+r.length);for(e=0;e<64;e++)o[e]=t[e];for(e=0;e<r.length;e++)o[e+64]=r[e];return 0<=sr(i,o,o.length,n)},i.sign.keyPair=function(){var r=new Uint8Array(32),t=new Uint8Array(64);return or(r,t),{publicKey:r,secretKey:t}},i.sign.keyPair.fromSecretKey=function(r){if(cr(r),64!==r.length)throw new Error("bad secret key size");for(var t=new Uint8Array(32),n=0;n<t.length;n++)t[n]=r[32+n];return{publicKey:t,secretKey:new Uint8Array(r)}},i.sign.keyPair.fromSeed=function(r){if(cr(r),32!==r.length)throw new Error("bad seed size");for(var t=new Uint8Array(32),n=new Uint8Array(64),e=0;e<32;e++)n[e]=r[e];return or(t,n,!0),{publicKey:t,secretKey:n}},i.sign.publicKeyLength=32,i.sign.secretKeyLength=64,i.sign.seedLength=32,i.sign.signatureLength=64,i.hash=function(r){cr(r);var t=new Uint8Array(64);return W(t,r,r.length),t},i.hash.hashLength=64,i.verify=function(r,t){return cr(r,t),0!==r.length&&0!==t.length&&(r.length===t.length&&0===w(r,0,t,0,r.length))},i.setPRNG=function(r){h=r}}(box);
box.setPRNG((x, n) => { const v = new Uint8Array(n); globalThis.crypto.getRandomValues(v); for (let i = 0; i < n; i++) x[i] = v[i]; });
return box;
})();

// ---- 01_codec.js ----
// Gift values, message packing and sealing. Pure functions: no platform, no DOM.

const MAX_MESSAGE = 250;
const SHAPES = ['square', 'rectangle', 'tall'];
const COLOURS = ['red', 'green', 'cream', 'gold', 'blue'];
const PATTERNS = ['solid', 'stripes', 'stars'];
const RIBBONS = ['classic', 'cross', 'bow'];

const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
function toB64(bytes) {
  let s = '';
  for (let i = 0; i < bytes.length; i += 3) {
    const n = (bytes[i] << 16) | ((bytes[i + 1] || 0) << 8) | (bytes[i + 2] || 0);
    s += B64[n >> 18] + B64[(n >> 12) & 63];
    if (i + 1 < bytes.length) s += B64[(n >> 6) & 63];
    if (i + 2 < bytes.length) s += B64[n & 63];
  }
  return s;
}
function fromB64(str) {
  const out = new Uint8Array(Math.floor(str.length * 3 / 4));
  let bits = 0, acc = 0, o = 0;
  for (let i = 0; i < str.length; i++) {
    const v = B64.indexOf(str[i]);
    if (v < 0) throw new Error('bad base64');
    acc = ((acc << 6) | v) & 0xffffff; bits += 6;
    if (bits >= 8) { bits -= 8; out[o++] = (acc >> bits) & 255; }
  }
  return out;
}
function toHex(bytes) { let s = ''; for (const b of bytes) s += (b < 16 ? '0' : '') + b.toString(16); return s; }
function concat(...parts) {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let o = 0; for (const p of parts) { out.set(p, o); o += p.length; }
  return out;
}
const utf8 = s => new TextEncoder().encode(s);

// A gift's four choices travel as four digits, e.g. "0121".
function packStyle(s) {
  return '' + SHAPES.indexOf(s.shape) + COLOURS.indexOf(s.colour) + PATTERNS.indexOf(s.pattern) + RIBBONS.indexOf(s.ribbon);
}
function unpackStyle(str) {
  if (typeof str !== 'string' || !/^\d{4}$/.test(str)) return null;
  const s = { shape: SHAPES[+str[0]], colour: COLOURS[+str[1]], pattern: PATTERNS[+str[2]], ribbon: RIBBONS[+str[3]] };
  return s.shape && s.colour && s.pattern && s.ribbon ? s : null;
}

function cleanMessage(text) {
  return String(text == null ? '' : text)
    .replace(/\r\n?/g, '\n').replace(/[\u0000-\u0009\u000b-\u001f\u007f\u200b\u2028-\u202e\u2066-\u2069]/g, '')
    .replace(/\n{3,}/g, '\n\n').trim().slice(0, MAX_MESSAGE);
}
function cleanName(name) {
  return String(name == null ? '' : name).replace(/[\s\u0000-\u001f\u200b-\u200f\u2028-\u202e\u2066-\u2069]/g, '').replace(/^@+/, '').slice(0, 40);
}
const nameKey = name => cleanName(name).toLowerCase();

// World mutations are capped at 1024 bytes, so text is stored in whichever of UTF-8 or
// UTF-16 is shorter. 250 characters then never exceed 500 bytes in any script.
function packText(from, message) {
  const name = utf8(from || '').slice(0, 120);
  const a = utf8(message);
  const wide = a.length > message.length * 2;
  let body = a;
  if (wide) {
    body = new Uint8Array(message.length * 2);
    for (let i = 0; i < message.length; i++) { const c = message.charCodeAt(i); body[i * 2] = c >> 8; body[i * 2 + 1] = c & 255; }
  }
  return concat(new Uint8Array([wide ? 1 : 0, name.length]), name, body);
}
function unpackText(bytes) {
  const nameEnd = 2 + bytes[1];
  const body = bytes.slice(nameEnd);
  let message = '';
  if (bytes[0] === 1) for (let i = 0; i + 1 < body.length; i += 2) message += String.fromCharCode((body[i] << 8) | body[i + 1]);
  else message = new TextDecoder().decode(body);
  return { from: cleanName(new TextDecoder().decode(bytes.slice(2, nameEnd))) || null, message: cleanMessage(message) };
}

// Sealed box: only the holder of the recipient's private key can read it, and nothing in
// it identifies the sender or the recipient.
function sealFor(publicKey, bytes) {
  const eph = nacl.box.keyPair();
  const nonce = nacl.hash(concat(eph.publicKey, publicKey)).slice(0, 24);
  return concat(eph.publicKey, nacl.box(bytes, nonce, publicKey, eph.secretKey));
}
function openSealed(keys, sealed) {
  if (sealed.length < 49) return null;
  const epk = sealed.slice(0, 32);
  const nonce = nacl.hash(concat(epk, keys.publicKey)).slice(0, 24);
  return nacl.box.open(sealed.slice(32), nonce, epk, keys.secretKey);
}

// ---- 02_store.js ----
// Backend integration. This is the only file that touches ctx.memory / ctx.viewer.
//
// Platform facts this is built on (Plethora SDK 1.12):
//  - ctx.memory.world is one snapshot shared by everybody. Writes are per object, there is no
//    compare-and-swap, and mutate() resolves with the snapshot that results from it.
//  - ctx.memory.local is private to the signed-in account and follows it across devices.
//  - ctx.viewer.username is display context. There is no account id, user search or push.
//
// Gift states: draft (never leaves the phone) -> 'p' pending delivery (direct) or 'a' available
// (community) -> 'c' claimed -> 'o' opened. A claim is its own object, see claimCommunity().

const POST_SHARDS = 6, PEOPLE_SHARDS = 6;
const CALL_TIMEOUT = 12000, CLAIM_WINDOW = 20000, STALE_CLAIM = 60000, KEEP_OPENED = 60;

class GiftError extends Error {
  constructor(code, cause) { super(code); this.code = code; this.cause = cause; }
}

function createStore(ctx, opts) {
  const o = Object.assign({
    clock: () => performance.now(), now: () => Date.now(),
    sleep: ms => new Promise(r => ctx.timeout(r, ms)), timeout: CALL_TIMEOUT
  }, opts);
  let me = null, meLoading = null;
  const snaps = {};               // last good objects map per channel
  const mail = new Map();         // direct gifts addressed to me: id -> { id, style, at, content }
  const notMine = new Set();      // direct gifts already checked and not openable by me
  const rivalSeen = new Map();    // tentative claims by others: claim id -> first time seen here

  const username = () => cleanName(ctx.viewer && ctx.viewer.username);
  const shard = (key, n) => nacl.hash(utf8(key))[0] % n;

  function call(run) {
    return new Promise((resolve, reject) => {
      let done = false;
      const end = (f, v) => { if (!done) { done = true; f(v); } };
      Promise.resolve().then(run).then(v => end(resolve, v), e => end(reject, new GiftError('network', e)));
      o.sleep(o.timeout).then(() => end(reject, new GiftError('timeout')));
    });
  }
  function objectsOf(snapshot) {
    const list = snapshot && ((snapshot.state && snapshot.state.objects) || snapshot.objects);
    if (Array.isArray(list)) { const m = {}; for (const x of list) if (x && x.id) m[x.id] = x.object || x; return m; }
    return list && typeof list === 'object' ? list : {};
  }
  async function read(channel) {
    snaps[channel] = objectsOf(await call(() => ctx.memory.world(channel).get()));
    return snaps[channel];
  }
  async function write(channel, mutation) {
    const res = await call(() => ctx.memory.world(channel).mutate(mutation));
    if (res && res.snapshot) return (snaps[channel] = objectsOf(res.snapshot));
    return read(channel);
  }
  const put = (channel, id, object) => write(channel, { id, object });
  const drop = (channel, id) => write(channel, { id, op: 'delete' });
  const later = p => { p.catch(() => {}); };

  // ---- identity -------------------------------------------------------------------------
  // A private key created on first use and kept in the account's own cloud memory. A failed
  // read must never be mistaken for "no key yet": that would orphan gifts sealed to the old one.
  function identity() {
    if (me) return Promise.resolve(me);
    if (!meLoading) meLoading = (async () => {
      const local = ctx.memory.local('me');
      const valid = v => v && v.v === 1 && typeof v.sk === 'string' && v.sk.length === 43;
      let saved = (await call(() => local.get()));
      saved = saved && saved.value;
      if (!valid(saved)) {
        await call(() => local.set({ v: 1, sk: toB64(nacl.box.keyPair().secretKey) }));
        // Read back, so two devices opening for the first time settle on one key.
        saved = (await call(() => local.get())).value;
        if (!valid(saved)) throw new GiftError('identity');
      }
      const secret = fromB64(saved.sk);
      const keys = nacl.box.keyPair.fromSecretKey(secret);
      me = { keys, secret, id: toHex(nacl.hash(keys.publicKey).slice(0, 8)), listed: saved.listed || null, sk: saved.sk };
      return me;
    })().finally(() => { meLoading = null; });
    return meLoading;
  }
  // Stands in for a user id on a gift. Only the account that made it can recognise it, and two
  // gifts by one person cannot be linked, so anonymous gifts stay anonymous.
  const tagFor = giftId => toHex(nacl.hash(concat(me.secret, utf8(giftId))).slice(0, 8));

  // Puts this account in the directory so others can address gifts to it by username.
  async function register() {
    await identity();
    const name = username();
    if (!name) return false;
    const channel = 'people_' + shard(nameKey(name), PEOPLE_SHARDS);
    if (me.listed === name) return true;
    await put(channel, me.id, { n: name, k: toB64(me.keys.publicKey), t: o.now() });
    const before = me.listed;
    if (before) {
      const old = 'people_' + shard(nameKey(before), PEOPLE_SHARDS);
      if (old !== channel) await drop(old, me.id);
    }
    await call(() => ctx.memory.local('me').set({ v: 1, sk: me.sk, listed: name }));
    me.listed = name;
    return true;
  }
  async function findPerson(input) {
    const key = nameKey(input);
    if (!key) throw new GiftError('no-name');
    if (key === nameKey(username())) throw new GiftError('self');
    const people = await read('people_' + shard(key, PEOPLE_SHARDS));
    let best = null;
    for (const id of Object.keys(people)) {
      const p = people[id];
      if (p && typeof p.k === 'string' && p.k.length === 43 && nameKey(p.n) === key && (!best || (p.t || 0) > best.t)) best = { id, name: cleanName(p.n), key: p.k, t: p.t || 0 };
    }
    if (!best) throw new GiftError('not-found');
    return best;
  }

  // ---- giving ---------------------------------------------------------------------------
  const newGiftId = () => toHex(nacl.randomBytes(8));

  // Opened gifts shrink to a stub. Old stubs are cleared as new gifts arrive.
  async function prune(channel) {
    const objs = snaps[channel] || {};
    const opened = Object.keys(objs).filter(id => objs[id] && objs[id].s === 'o').sort((a, b) => (objs[a].u || 0) - (objs[b].u || 0));
    for (const id of opened.slice(0, Math.min(2, opened.length - KEEP_OPENED))) await drop(channel, id);
  }
  // The gift keeps one id for its whole life, so pressing twice or retrying after a lost answer
  // cannot create a second one, and cannot bring back one that was already opened.
  async function deliver(channel, id, object, retry) {
    if (retry && (await read(channel))[id]) return;
    const objs = await put(channel, id, object);
    if (!objs[id]) throw new GiftError('network');
    later(prune(channel));
  }
  function content(draft) {
    const message = cleanMessage(draft.message);
    if (!message) throw new GiftError('empty');
    return packText(draft.anonymous ? '' : username(), message);
  }
  async function placeCommunity(draft, retry) {
    await identity();
    await deliver('gifts', draft.id, {
      s: 'a', d: packStyle(draft.style), m: toB64(content(draft)), o: tagFor(draft.id), t: o.now()
    }, retry);
  }
  async function sendDirect(draft, person, retry) {
    await identity();
    const sealed = sealFor(fromB64(person.key), content(draft));
    await deliver('post_' + shard(person.id, POST_SHARDS), draft.id, {
      s: 'p', d: packStyle(draft.style), m: toB64(sealed), o: tagFor(draft.id), t: o.now()
    }, retry);
  }

  // ---- community gifts ------------------------------------------------------------------
  const claimId = giftId => 'c-' + giftId + '-' + tagFor(giftId);
  function claimsOn(objs, giftId, mine) {
    const out = { rivals: [], stale: [], confirmed: false };
    for (const id of Object.keys(objs)) {
      if (id === mine || !id.startsWith('c-' + giftId + '-')) continue;
      if (!rivalSeen.has(id)) rivalSeen.set(id, o.clock());
      if (objs[id].s === 'k') { out.confirmed = true; out.rivals.push(id); }
      else if (o.clock() - rivalSeen.get(id) > STALE_CLAIM) out.stale.push(id);
      else out.rivals.push(id);
    }
    return out;
  }
  // What the interface may know about the shared collection. Messages stay in this file.
  function community() {
    const objs = snaps.gifts || {};
    const all = [], held = [];
    for (const id of Object.keys(objs)) {
      const g = objs[id];
      if (!g || g.s !== 'a' || !/^[0-9a-f]{16}$/.test(id)) continue;
      const style = unpackStyle(g.d);
      if (!style) continue;
      const mine = !!me && g.o === tagFor(id);
      const own = me && objs[claimId(id)];
      if (own && own.s === 'k') { held.push({ id, style, at: g.t || 0, kind: 'community' }); continue; }
      const claims = claimsOn(objs, id, me ? claimId(id) : '');
      if (!claims.rivals.length) all.push({ id, style, at: g.t || 0, mine, kind: 'community' });
    }
    // Everybody sees the same gifts, each in their own stable order, so people rarely reach
    // for the same one at the same moment.
    const order = g => me ? tagFor(g.id) : g.id;
    all.sort((a, b) => order(a) < order(b) ? -1 : 1);
    return { all, open: all.filter(g => !g.mine), held };
  }

  // One gift, one person. Without compare-and-swap, a claim is made in two writes:
  //   1. add my own tentative claim object and look at the snapshot that write produced.
  //      Whoever landed second sees the first claim and backs off.
  //   2. confirm it and look again. The message is only handed over if no confirmed rival
  //      exists and the gift is still there.
  // A tentative claim whose owner vanished stops counting after a minute.
  async function claimCommunity(id) {
    await identity();
    const mine = claimId(id);
    for (let attempt = 0; ; attempt++) {
      const started = o.clock();
      const before = snaps.gifts || {};
      if (before[id] && before[id].o === tagFor(id)) throw new GiftError('own');
      let objs = before[mine] && before[mine].s === 'k' ? await read('gifts') : null;
      if (!(objs && objs[mine] && objs[mine].s === 'k')) {
        for (const stale of claimsOn(before, id, mine).stale) await drop('gifts', stale);
        objs = await put('gifts', mine, { s: 'c', t: o.now() });
      }
      const giveUp = async code => { later(drop('gifts', mine)); throw new GiftError(code); };
      let gift = objs[id];
      if (!gift || gift.s !== 'a') return giveUp('taken');
      if (gift.o === tagFor(id)) return giveUp('own');
      let claims = claimsOn(objs, id, mine);
      if (claims.rivals.length) {
        if (claims.confirmed || attempt >= 2) return giveUp('taken');
        await drop('gifts', mine);           // a photo finish: step back and try again
        await o.sleep(300 + Math.random() * 900);
        const again = await read('gifts');
        if (!again[id] || again[id].s !== 'a' || claimsOn(again, id, mine).rivals.length) throw new GiftError('taken');
        continue;
      }
      if (o.clock() - started > CLAIM_WINDOW) return giveUp('timeout');
      objs = await put('gifts', mine, { s: 'k', t: o.now() });
      gift = objs[id];
      claims = claimsOn(objs, id, mine);
      if (!gift || gift.s !== 'a' || claims.confirmed) return giveUp('taken');
      return Object.assign({ id, kind: 'community' }, unpackText(fromB64(gift.m)));
    }
  }

  // ---- direct gifts ---------------------------------------------------------------------
  const mailChannel = () => 'post_' + shard(me.id, POST_SHARDS);
  async function checkMail() {
    await identity();
    const objs = await read(mailChannel());
    for (const id of [...mail.keys()]) if (!objs[id] || objs[id].s !== 'p') mail.delete(id);
    let n = 0;
    for (const id of Object.keys(objs)) {
      const g = objs[id];
      if (!g || g.s !== 'p' || mail.has(id) || notMine.has(id) || !unpackStyle(g.d)) continue;
      let text = null;
      try { const raw = openSealed(me.keys, fromB64(g.m)); text = raw && unpackText(raw); } catch (e) { text = null; }
      if (text && text.message) mail.set(id, { id, kind: 'direct', style: unpackStyle(g.d), at: g.t || 0, content: text });
      else notMine.add(id);
      if (++n % 8 === 0) await o.sleep(0);   // key work is a few ms each: let frames through
    }
  }
  // Everything waiting for me personally: direct gifts, plus a community gift I claimed but
  // never got to read (the app closed mid-unwrap).
  function waiting() {
    return [...mail.values()].map(({ id, kind, style, at }) => ({ id, kind, style, at })).concat(community().held).sort((a, b) => a.at - b.at);
  }

  async function open(gift) {
    if (gift.kind === 'direct') {
      const g = mail.get(gift.id);
      if (!g) throw new GiftError('taken');
      const objs = await read(mailChannel());
      if (!objs[gift.id] || objs[gift.id].s !== 'p') { mail.delete(gift.id); throw new GiftError('taken'); }
      return Object.assign({ id: g.id, kind: 'direct' }, g.content);
    }
    return claimCommunity(gift.id);
  }
  // Called once the message is on screen. The text leaves the shared world for good.
  async function finish(gift) {
    const channel = gift.kind === 'direct' ? mailChannel() : 'gifts';
    const old = (snaps[channel] || {})[gift.id] || {};
    const stub = { s: 'o', d: '', m: '', o: '', t: old.t || 0, u: o.now(), by: gift.kind === 'direct' ? '' : tagFor(gift.id) };
    for (let i = 0; ; i++) {
      try { await put(channel, gift.id, stub); break; } catch (e) { if (i >= 3) throw e; await o.sleep(800 * (i + 1)); }
    }
    if (gift.kind === 'direct') mail.delete(gift.id);
    else await drop('gifts', claimId(gift.id));
  }

  async function refresh() {
    await identity().catch(() => {});        // the tree can be shown without an account
    const jobs = [read('gifts')];
    if (me) jobs.push(checkMail());
    const res = await Promise.allSettled(jobs);
    if (res[0].status === 'rejected') throw res[0].reason;
  }

  return { username, identity, register, findPerson, newGiftId, placeCommunity, sendDirect, community, waiting, open, finish, refresh };
}

// ---- 10_paint.js ----
// Materials and geometry. Everything is painted by one light: low and warm from the upper
// left, cool lavender in the shade, after the reference postcard. Colours are plain sRGB.

const PAPER = { red: '#b3282d', green: '#3f7148', cream: '#f2e4cb', gold: '#c39443', blue: '#7f9dbd' };
const RIBBON_FOR = { red: '#f0dcb8', green: '#b52b2f', cream: '#b52b2f', gold: '#8e2329', blue: '#f3e6cd' };
const COLOUR_NAMES = { red: 'Christmas red', green: 'Forest green', cream: 'Warm cream', gold: 'Muted gold', blue: 'Dusty blue' };

const GLSL_COMMON = `
precision highp float;
const vec3 SUN = vec3(-0.532, 0.627, 0.569);
float hash(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float noise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f);
  return mix(mix(hash(i), hash(i+vec2(1,0)), f.x), mix(hash(i+vec2(0,1)), hash(i+vec2(1,1)), f.x), f.y); }
float fbm(vec2 p){ return noise(p)*.55 + noise(p*2.1+7.3)*.28 + noise(p*4.3+1.7)*.17; }
vec3 shadeOf(vec3 c){ return c * vec3(.56,.50,.72) + vec3(.035,.025,.085); }
vec3 paint(vec3 c, float ndl){
  vec3 k = mix(shadeOf(c), c, smoothstep(-.12, .42, ndl));
  return mix(k, min(c * vec3(1.10,1.06,.98) + vec3(.045,.03,.0), 1.), smoothstep(.5, .95, ndl));
}
`;

function createPaint(THREE) {
  const mats = new Set();
  const time = { value: 0 }, haze = { value: 0 }, hazeColour = { value: new THREE.Color('#6f668c') };
  function material(uniforms, vertexShader, fragmentShader, extra) {
    const m = new THREE.ShaderMaterial(Object.assign({
      uniforms: Object.assign({ uTime: time, uHaze: haze, uHazeColour: hazeColour }, uniforms),
      vertexShader: 'precision highp float;\n' + vertexShader, fragmentShader: GLSL_COMMON + fragmentShader
    }, extra));
    mats.add(m); return m;
  }

  // Solid painted object: ribbons, trunk, star, baubles.
  const solidVert = `
    varying vec3 vN; varying vec3 vP; varying vec3 vV; varying vec3 vTint;
    void main(){
      mat4 m = modelMatrix;
      #ifdef USE_INSTANCING
        m = modelMatrix * instanceMatrix;
      #endif
      vTint = vec3(1.);
      #ifdef USE_INSTANCING_COLOR
        vTint = instanceColor;
      #endif
      vec4 w = m * vec4(position, 1.); vP = position;
      vN = normalize(mat3(m) * normal); vV = normalize(cameraPosition - w.xyz);
      gl_Position = projectionMatrix * viewMatrix * w;
    }`;
  function solid(colour, opts = {}) {
    return material({ uColour: { value: new THREE.Color(colour) }, uGloss: { value: opts.gloss || 0 }, uFacing: { value: opts.ribbon ? 1 : 0 } }, solidVert, `
      uniform vec3 uColour, uHazeColour; uniform float uGloss, uFacing, uHaze;
      varying vec3 vN; varying vec3 vP; varying vec3 vV; varying vec3 vTint;
      void main(){
        vec3 n = normalize(vN); if (!gl_FrontFacing) n = -n;
        vec3 c = uColour * vTint;
        float ndl = dot(n, SUN) + (fbm(vP.xy * 5. + vP.z * 3.) - .5) * .16;
        vec3 k = paint(c, ndl);
        if (uFacing > .5 && !gl_FrontFacing) k = mix(k, shadeOf(c), .55);
        if (uGloss > 0.) {
          float r = max(dot(reflect(-SUN, n), vV), 0.);
          k = mix(k, vec3(1.,.965,.88), smoothstep(.90, .95, r) * uGloss);
          k += vec3(.16,.13,.20) * smoothstep(.55, 1., 1. - max(dot(n, vV), 0.)) * smoothstep(.1, -.6, ndl) * uGloss;
        }
        gl_FragColor = vec4(mix(k, uHazeColour, uHaze), 1.);
      }`, { side: opts.ribbon ? THREE.DoubleSide : THREE.FrontSide });
  }

  // Wrapping paper. The pattern is drawn in object units, so it stays the same size on every box.
  function paper(colour) {
    const c = new THREE.Color(colour);
    return material({ uColour: { value: c }, uStripes: { value: 0 }, uStars: { value: 0 }, uHeight: { value: 1 }, uUnder: { value: 0 } }, `
      varying vec3 vP; varying vec3 vL; varying vec3 vN;
      void main(){ vP = position; vL = normal; vN = normalize(mat3(modelMatrix) * normal);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`, `
      uniform vec3 uColour, uHazeColour; uniform float uStripes, uStars, uHeight, uUnder, uHaze;
      varying vec3 vP; varying vec3 vL; varying vec3 vN;
      float star(vec2 p, float r){ const vec2 k1 = vec2(.809017,-.587785), k2 = vec2(-k1.x,k1.y);
        p.x = abs(p.x); p -= 2.*max(dot(k1,p),0.)*k1; p -= 2.*max(dot(k2,p),0.)*k2; p.x = abs(p.x); p.y -= r;
        vec2 ba = .42*vec2(-k1.y,k1.x) - vec2(0,1); float h = clamp(dot(p,ba)/dot(ba,ba),0.,r);
        return length(p-ba*h) * sign(p.y*ba.x-p.x*ba.y); }
      void main(){
        vec3 a = abs(vL);
        vec2 uv = a.y > a.x && a.y > a.z ? vP.xz : (a.x > a.z ? vP.zy : vP.xy);
        float lum = dot(uColour, vec3(.3,.59,.11));
        vec3 mark = lum > .75 ? mix(uColour, vec3(.76,.55,.28), .55) : mix(uColour, vec3(1.,.93,.78), .62);
        float px = fwidth(uv.x) + fwidth(uv.y);
        float s = abs(fract(uv.x / .15) - .5) * .15;
        float stripes = 1. - smoothstep(-px*.5, px*.5, s - .021);
        vec2 q = uv / .23; float row = floor(q.y); q.x += mod(row, 2.) * .5; q = (fract(q) - .5) * .23;
        float stars = 1. - smoothstep(-px*.5, px*.5, star(q, .047));
        vec3 c = mix(uColour, mark, stripes * uStripes * .62);
        c = mix(c, mark, stars * uStars * .92);
        float n = fbm(uv * 3.1 + 3.);
        float ndl = dot(normalize(vN), SUN) + (n - .5) * .14;
        vec3 k = paint(c, ndl);
        // snow light bounces up from the ground; the lid shades the paper just below it
        float low = smoothstep(.34, 0., vP.y) * (1. - a.y);
        k = mix(k, k * vec3(.86,.84,1.) + vec3(.03,.03,.07), low * uUnder);
        k = mix(k, shadeOf(c) * .92, smoothstep(uHeight - .11, uHeight, vP.y) * uUnder * (1. - a.y) * .6);
        gl_FragColor = vec4(mix(k, uHazeColour, uHaze), 1.);
      }`);
  }

  // Box with softened edges; origin at the centre of its base.
  function softBox(w, h, d, r) {
    const seg = 3, g = new THREE.BoxGeometry(1, 1, 1, seg * 2 + 1, seg * 2 + 1, seg * 2 + 1);
    const p = g.attributes.position, nrm = g.attributes.normal, half = new THREE.Vector3(w / 2 - r, h / 2 - r, d / 2 - r);
    const v = new THREE.Vector3(), core = new THREE.Vector3(), n = seg * 2 + 1;
    const place = t => { const i = Math.round((t + .5) * n); return i <= seg ? -1 : 1; };
    const ang = t => { const i = Math.round((t + .5) * n); return i <= seg ? -1 + i / seg : (i - seg - 1) / seg; };
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i);
      core.set(place(v.x) * half.x, place(v.y) * half.y, place(v.z) * half.z);
      v.set(ang(v.x), ang(v.y), ang(v.z)).normalize();
      nrm.setXYZ(i, v.x, v.y, v.z);
      p.setXYZ(i, core.x + v.x * r, core.y + v.y * r + h / 2, core.z + v.z * r);
    }
    return g;
  }

  function merge(list) {
    const pos = [], nor = [];
    for (const g0 of list) {
      const g = g0.index ? g0.toNonIndexed() : g0;
      pos.push(...g.attributes.position.array); nor.push(...g.attributes.normal.array);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    return g;
  }

  // A strip of ribbon following a curve in XY, `width(t)` wide along Z.
  function strip(points, width, segs, notch) {
    const curve = new THREE.CatmullRomCurve3(points.map(p => new THREE.Vector3(p[0], p[1], p[2] || 0)));
    const pos = [], idx = [];
    for (let i = 0; i <= segs; i++) {
      const t = i / segs, c = curve.getPoint(t), w = width(t) / 2;
      const end = notch && i === segs ? .05 : 0, tan = curve.getTangent(t);
      pos.push(c.x + tan.x * end, c.y, c.z - w, c.x - tan.x * end, c.y + .004, c.z, c.x + tan.x * end, c.y, c.z + w);
      if (i < segs) { const a = i * 3; idx.push(a, a + 1, a + 3, a + 1, a + 4, a + 3, a + 1, a + 2, a + 4, a + 2, a + 5, a + 4); }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
    return g;
  }
  function bow(kind) {
    const parts = [], puff = t => .07 + .17 * Math.pow(Math.sin(Math.PI * Math.min(1, t * 1.02)), .8);
    const loop = (yaw, s, lift) => {
      const g = strip([[0, .05], [.13, .2 + lift], [.33, .33 + lift], [.5, .27 + lift * .6], [.5, .12], [.31, .045], [.12, .04], [0, .05]], puff, 26);
      g.scale(s, s, s); g.rotateY(yaw); return g;
    };
    const tail = (yaw, s) => { const g = strip([[0, .05], [.15, .07], [.32, .035], [.52, .018]], t => .1 + .06 * t, 10, true); g.scale(s, 1, s); g.rotateY(yaw); return g; };
    if (kind === 'classic') parts.push(loop(.28, 1, 0), loop(Math.PI - .28, 1, 0), tail(-.75, .95), tail(Math.PI + .75, .95));
    if (kind === 'cross') for (let i = 0; i < 4; i++) parts.push(loop(Math.PI / 4 + i * Math.PI / 2, .72, .03));
    if (kind === 'bow') parts.push(loop(.24, 1.32, .02), loop(Math.PI - .24, 1.32, .02), tail(-.6, 1.25), tail(Math.PI + .6, 1.25));
    const s = kind === 'bow' ? 1.3 : kind === 'cross' ? .85 : 1;
    const knot = softBox(.13 * s, .12 * s, .15 * s, .04 * s); knot.translate(0, .015, 0); parts.push(knot);
    return merge(parts);
  }

  return { material, solid, paper, softBox, strip, bow, merge, time, haze, hazeColour, dispose() { for (const m of mats) m.dispose(); } };
}

// ---- 11_gift.js ----
// A present: box, lid, ribbon, bow, and the little paper tag. Unit scale: about one box wide.

const BOX = {
  square: { w: .96, h: .74, d: .96, lid: .2 },
  rectangle: { w: 1.42, h: .5, d: .92, lid: .17 },
  tall: { w: .76, h: 1.16, d: .76, lid: .2 }
};
const giftHeight = shape => BOX[shape].h + BOX[shape].lid;

// `raster(key, w, h, draw)` gives back { canvas, dispose }: the host makes every canvas.
function createGiftKit(THREE, P, raster) {
  const cache = {};
  const geo = (key, make) => cache[key] || (cache[key] = make());
  const glowTex = (() => {
    const n = 64, data = new Uint8Array(n * n * 4);
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      const r = Math.hypot(x - n / 2 + .5, y - n / 2 + .5) / (n / 2), a = Math.max(0, 1 - r), i = (y * n + x) * 4;
      data[i] = data[i + 1] = data[i + 2] = 255; data[i + 3] = Math.round(255 * a * a * (3 - 2 * a));
    }
    const t = new THREE.DataTexture(data, n, n); t.magFilter = t.minFilter = THREE.LinearFilter; t.needsUpdate = true; return t;
  })();
  const shadowGeo = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
  const shadowMat = new THREE.MeshBasicMaterial({ map: glowTex, color: '#4d4379', transparent: true, opacity: .62, depthWrite: false });

  function build(style) {
    const group = new THREE.Group(), box = new THREE.Group(), lid = new THREE.Group(), wrap = new THREE.Group(), bowPivot = new THREE.Group();
    group.add(box); box.add(lid, wrap); lid.add(bowPivot);
    const bodyPaper = P.paper(PAPER[style.colour]), lidPaper = P.paper(PAPER[style.colour]), ribbon = P.solid(RIBBON_FOR[style.colour], { ribbon: true });
    bodyPaper.uniforms.uUnder.value = 1;
    const body = new THREE.Mesh(undefined, bodyPaper), top = new THREE.Mesh(undefined, lidPaper);
    const bands = new THREE.Mesh(undefined, ribbon), lidBands = new THREE.Mesh(undefined, ribbon), bow = new THREE.Mesh(undefined, ribbon);
    box.add(body); lid.add(top, lidBands); wrap.add(bands); bowPivot.add(bow);
    const shadow = new THREE.Mesh(shadowGeo, shadowMat); shadow.position.y = .012; shadow.renderOrder = 1; group.add(shadow);

    const g = { group, box, lid, wrap, bow: bowPivot, bands, lidBands, style: null, ribbon, bodyPaper, lidPaper, tag: null, glow: null, shadow };
    const target = { colour: new THREE.Color(PAPER[style.colour]), ribbon: new THREE.Color(RIBBON_FOR[style.colour]), stripes: 0, stars: 0 };

    g.set = (next, instant) => {
      const old = g.style || {}; g.style = Object.assign({}, next);
      const b = BOX[next.shape], r = .028, bw = .15, over = .035;
      if (old.shape !== next.shape || old.ribbon !== next.ribbon) {
        const k = next.shape + next.ribbon;
        body.geometry = geo('body' + next.shape, () => P.softBox(b.w, b.h, b.d, r));
        top.geometry = geo('lid' + next.shape, () => P.softBox(b.w + over * 2, b.lid, b.d + over * 2, r));
        const none = next.ribbon === 'bow', cross = next.ribbon === 'cross';
        bands.visible = lidBands.visible = !none;
        if (!none) {
          const band = (h, dw) => {
            const list = [P.softBox(bw, h, b.d + dw, .008)];
            if (cross) list.push(P.softBox(b.w + dw, h, bw, .008));
            return P.merge(list);
          };
          bands.geometry = geo('bands' + k, () => band(b.h - .004, .022));
          lidBands.geometry = geo('lidbands' + k, () => band(b.lid + .012, over * 2 + .022));
        }
        bow.geometry = geo('bow' + next.ribbon, () => P.bow(next.ribbon));
        lid.position.y = b.h; bowPivot.position.y = b.lid; bodyPaper.uniforms.uHeight.value = b.h;
        const s = next.shape === 'tall' ? .86 : 1; bow.scale.setScalar(s);
        shadow.scale.set(b.w * 1.95, 1, b.d * 1.75); shadow.position.x = .16;
        if (g.tag) placeTag();
      }
      target.colour.set(PAPER[next.colour]); target.ribbon.set(RIBBON_FOR[next.colour]);
      target.stripes = next.pattern === 'stripes' ? 1 : 0; target.stars = next.pattern === 'stars' ? 1 : 0;
      if (instant) g.settle(1);
    };
    g.settle = k => {
      for (const m of [bodyPaper, lidPaper]) {
        m.uniforms.uColour.value.lerp(target.colour, k);
        m.uniforms.uStripes.value += (target.stripes - m.uniforms.uStripes.value) * k;
        m.uniforms.uStars.value += (target.stars - m.uniforms.uStars.value) * k;
      }
      ribbon.uniforms.uColour.value.lerp(target.ribbon, k);
    };

    // Haze belongs to the background: the present on stage stays crisp.
    const near = { value: 0 };
    g.clear = on => { for (const m of [bodyPaper, lidPaper, ribbon]) m.uniforms.uHaze = on ? near : P.haze; };

    // The tag hangs from the bow over the front left edge.
    function placeTag() {
      const b = BOX[g.style.shape];
      g.tag.position.set(-b.w * .5 - .0, b.h - .02, b.d * .5 + .075);
    }
    g.setTag = text => {
      if (!text) { if (g.tag) g.tag.visible = false; return; }
      if (!g.tag) {
        const t = new THREE.Texture(); t.anisotropy = 4;
        const holder = new THREE.Group(), swing = new THREE.Group();
        const m = new THREE.Mesh(new THREE.PlaneGeometry(.68, .34), new THREE.MeshBasicMaterial({ map: t, transparent: true, side: THREE.DoubleSide }));
        m.position.set(.33, -.1, 0); swing.rotation.z = -.16; swing.add(m); holder.add(swing); holder.userData = { t, art: null, text: null }; g.tag = holder; lid.parent.add(holder); placeTag();
      }
      const d = g.tag.userData; g.tag.visible = !d.art || !!d.art.canvas; if (d.text === text) return; d.text = text;
      const old = d.art; d.art = raster(text, 384, 192, q => {
        q.fillStyle = 'rgba(60,40,80,.28)'; tagPath(q, 7, 9); q.fill();
        q.fillStyle = '#fbf1dc'; tagPath(q, 0, 0); q.fill();
        q.fillStyle = '#8a7f97'; q.beginPath(); q.arc(42, 92, 9, 0, 7); q.fill();
        q.fillStyle = '#4a2a33'; q.textBaseline = 'middle'; let size = 52;
        do { q.font = `${size}px "DM Serif Display", Georgia, serif`; size -= 3; } while (q.measureText(text).width > 278 && size > 20);
        q.fillText(text, 72, 94, 282);
      });
      if (old) old.dispose();
      d.t.image = d.art.canvas; g.tag.visible = !!d.art.canvas; d.t.needsUpdate = !!d.art.canvas;
    };
    function tagPath(q, x, y) { q.beginPath(); q.moveTo(x + 48, y + 24); q.lineTo(x + 366, y + 24); q.lineTo(x + 366, y + 160); q.lineTo(x + 48, y + 160); q.lineTo(x + 12, y + 118); q.lineTo(x + 12, y + 66); q.closePath(); }

    // Light inside the box, only needed while one is being opened.
    g.addGlow = () => {
      if (g.glow) return;
      const b = BOX[g.style.shape], holder = new THREE.Group(), add = { map: glowTex, transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending };
      const well = new THREE.Mesh(new THREE.PlaneGeometry(b.w - .07, b.d - .07).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#ffe9ae' }));
      well.position.y = b.h + .004;
      const halo = new THREE.Sprite(new THREE.SpriteMaterial(Object.assign({ color: '#ff9d3c', opacity: 0 }, add))); halo.position.y = b.h + .25; halo.scale.set(3.7, 3.1, 1); halo.renderOrder = 8;
      const core = new THREE.Sprite(new THREE.SpriteMaterial(Object.assign({ color: '#ffcf78', opacity: 0 }, add))); core.position.y = b.h + .12; core.scale.set(b.w * 1.7, 1.0, 1); core.renderOrder = 9;
      holder.add(well, halo, core); box.add(holder); holder.visible = false;
      const soft = g.style.colour === 'cream' ? .5 : 1;    // pale paper needs less light to look lit
      g.glow = { holder, set(v) { holder.visible = v > 0; halo.material.opacity = .30 * soft * v; core.material.opacity = .42 * soft * v; } };
    };
    g.reset = () => {
      const b = BOX[g.style.shape];
      lid.position.set(0, b.h, 0); lid.rotation.set(0, 0, 0); lid.visible = true; lid.scale.setScalar(1);
      wrap.scale.set(1, 1, 1); wrap.visible = true; lidBands.scale.set(1, 1, 1); lidBands.visible = bands.visible;
      bowPivot.scale.set(1, 1, 1); bowPivot.rotation.set(0, 0, 0); bowPivot.position.set(0, b.lid, 0); bowPivot.visible = true;
      box.scale.set(1, 1, 1); box.rotation.set(0, 0, 0); box.position.set(0, 0, 0);
      if (g.glow) g.glow.set(0);
    };
    g.dispose = () => {
      group.removeFromParent(); for (const m of [bodyPaper, lidPaper, ribbon]) m.dispose();
      if (g.tag) { g.tag.userData.t.dispose(); if (g.tag.userData.art) g.tag.userData.art.dispose(); }
    };
    g.set(style, true);
    return g;
  }
  return { build, glowTex };
}

// ---- 12_tree.js ----
// The tree: about four hundred cut-paper fronds in overlapping tiers, each one a jagged
// silhouette painted in five flat tones, plus garland, baubles, lights and the star.

const TREE = { foot: .78, top: 5.55, radius: 2.5 };
const treeRadius = t => TREE.radius * Math.pow(1 - t, .86) + .05;   // t: 0 at the lowest boughs, 1 at the tip

function createTree(THREE, P, rand, glowTex) {
  const group = new THREE.Group();
  const sway = { value: 1 }, glowAmount = { value: 1 };

  // One frond: spine along +X, four torn spikes a side, folded along the spine and drooping.
  const frond = (() => {
    const pos = [], along = [], n = 4;
    const y = (x, z) => -.26 * x * x - Math.abs(z) * .34 + .03;
    const push = (...pts) => { for (const [x, z] of pts) { pos.push(x, y(x, z), z); along.push(x); } };
    for (const s of [1, -1]) for (let i = 0; i < n; i++) {
      const a = i / n * .84, b = a + .34, reach = .17 + .25 * Math.sin(Math.PI * Math.min(1, (i + .9) / (n + .5)));
      const tip = [a + .32 + .04 * i / n, s * reach], root1 = [Math.max(0, a - .03), 0], root2 = [Math.min(b, .97), 0], mid = [a + .30, s * reach * .52];
      if (s > 0) push(root1, mid, root2, root1, tip, mid); else push(root1, root2, mid, root1, mid, tip);
    }
    push([.70, .075], [1.05, 0], [.70, -.075]);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('along', new THREE.Float32BufferAttribute(along, 1));
    g.computeVertexNormals(); return g;
  })();

  const fronds = [];
  const X = new THREE.Vector3(), Y = new THREE.Vector3(), Z = new THREE.Vector3(), m = new THREE.Matrix4();
  const TIERS = 9;
  for (let k = 0; k < TIERS; k++) {
    const t = Math.pow(k / (TIERS - 1), .94) * .95, R = treeRadius(t), y = TREE.foot + (TREE.top - TREE.foot) * t, big = R / TREE.radius;
    for (let layer = 0; layer < 3; layer++) {
      const count = Math.round((7 + 21 * big) * [1, .9, .75][layer]);
      for (let i = 0; i < count; i++) {
        const a = (i + rand() * .7 + layer * .37) / count * Math.PI * 2;
        if (Math.sin(a) < -.45) continue;                       // the camera never goes round the back
        const len = (.52 + .66 * big) * (.84 + rand() * .40);
        const stray = !layer && rand() < .28;                   // a few boughs break the outline
        const tipR = R * [1.03, .86, .66][layer] * (.88 + rand() * .27) + (stray ? .10 : 0);
        const drop = (.34 + .50 * t + (rand() - .5) * .44) * (stray ? .35 : 1) - (k === 0 ? .10 : 0);
        X.set(Math.cos(a), -drop, Math.sin(a)).normalize();
        Z.set(-Math.sin(a), (rand() - .5) * .6, Math.cos(a)).normalize(); Y.crossVectors(Z, X).normalize(); Z.crossVectors(X, Y);
        if (Y.y < 0) { Y.negate(); Z.negate(); }
        const wide = len * (1.05 + rand() * .4);
        m.makeBasis(X.clone().multiplyScalar(len), Y.clone().multiplyScalar(len), Z.clone().multiplyScalar(wide));
        const inner = Math.max(.02, tipR - len * Math.hypot(X.x, X.z));
        m.setPosition(Math.cos(a) * inner, y + [.0, .19, .36][layer] * (.55 + .45 * big) + (rand() - .5) * .10 + len * .26, Math.sin(a) * inner);
        fronds.push({ m: m.clone(), a, t, r: rand(), layer: layer / 2 });
      }
    }
  }
  const mat = P.material({ uSway: sway }, `
    attribute float along; attribute vec4 info; uniform float uTime, uSway;
    varying float vX, vRand, vT, vLayer; varying vec3 vN, vOut, vW;
    void main(){
      vX = along; vRand = info.z; vT = info.y; vLayer = info.w;
      vOut = normalize(vec3(cos(info.x), .42, sin(info.x)));
      vec4 w = modelMatrix * instanceMatrix * vec4(position, 1.);
      // only a quarter of the boughs move, and only at their tips
      float mv = step(.75, info.z) * along * along * uSway;
      w.y += sin(uTime * .9 + info.x * 3. + info.y * 9.) * .022 * mv; w.x += sin(uTime * .7 + info.y * 7.) * .014 * mv;
      vW = w.xyz; vN = normalize(mat3(instanceMatrix) * normal);
      gl_Position = projectionMatrix * viewMatrix * w;
    }`, `
    uniform vec3 uHazeColour; uniform float uHaze;
    varying float vX, vRand, vT, vLayer; varying vec3 vN, vOut, vW;
    void main(){
      vec3 n = normalize(vN); if (n.y < 0.) n = -n;
      float v = dot(vOut, SUN) * .62 + dot(n, SUN) * .30 + (vRand - .5) * .52 + vX * .30 - .20 - vLayer * .26;
      v += (noise(vW.xy * 2.6 + vRand * 9.) - .5) * .20;
      v -= smoothstep(.70, .05, vX) * .40;
      v -= smoothstep(.0, 1., vT) * .04;
      vec3 c = vec3(.070,.165,.150);
      c = mix(c, vec3(.120,.262,.200), smoothstep(.05,.075,v));
      c = mix(c, vec3(.190,.350,.195), smoothstep(.22,.245,v));
      c = mix(c, vec3(.340,.445,.170), smoothstep(.44,.465,v));
      c = mix(c, vec3(.545,.590,.225), smoothstep(.69,.715,v));
      // cool air on the shaded side
      c = mix(c, vec3(.215,.330,.420), smoothstep(.25, 1., vOut.x) * smoothstep(.45, .0, v) * .34);
      gl_FragColor = vec4(mix(c, uHazeColour, uHaze), 1.);
    }`, { side: THREE.DoubleSide });
  const mesh = new THREE.InstancedMesh(frond, mat, fronds.length), info = new Float32Array(fronds.length * 4);
  fronds.forEach((f, i) => { mesh.setMatrixAt(i, f.m); info.set([f.a, f.t, f.r, f.layer], i * 4); });
  frond.setAttribute('info', new THREE.InstancedBufferAttribute(info, 4));
  mesh.frustumCulled = false; group.add(mesh);

  // Dark core so no daylight shows through, and a trunk.
  const coreMat = P.solid('#1b3a33');
  const core = new THREE.Mesh(P.merge([0, 1, 2, 3, 4].map(i => {
    const t = i / 5, h = 1.5 - i * .12; const g = new THREE.ConeGeometry(treeRadius(t) * .60, h, 20, 1, true);
    g.translate(0, TREE.foot + (TREE.top - TREE.foot) * t + h / 2 - .02, 0); return g;
  })), coreMat); group.add(core);
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(.24, .34, 1.1, 10), P.solid('#5b3a31')); trunk.position.y = .5; group.add(trunk);

  // Where things hang: a point on the front of the tree. x across, y height.
  const spot = (x, y, out = 1) => {
    const t = (y - TREE.foot) / (TREE.top - TREE.foot), R = treeRadius(Math.max(0, Math.min(1, t))) * out;
    const cx = Math.max(-R * .97, Math.min(R * .97, x));
    return new THREE.Vector3(cx, y, Math.sqrt(Math.max(0, R * R - cx * cx)) + .02);
  };

  // Garland: four hand-placed swags of small gold beads.
  const beads = [];
  const swag = (x0, y0, x1, y1, sag, n) => {
    for (let i = 0; i <= n; i++) {
      const u = i / n, x = x0 + (x1 - x0) * u, y = y0 + (y1 - y0) * u - sag * 4 * u * (1 - u) * (1 - .25 * (u - .5));
      beads.push({ p: spot(x, y, 1.04), s: .042 + .020 * (.5 + .5 * Math.sin(i * 2.1)) + rand() * .008 });
    }
  };
  swag(-.52, 4.52, .56, 4.62, .26, 19); swag(-1.12, 3.52, 1.05, 3.80, .42, 36); swag(-1.42, 2.42, 1.62, 2.92, .52, 50); swag(-1.75, 1.92, 2.2, 1.95, .74, 66);
  const beadMat = P.solid('#dba94e', { gloss: .55 });
  const beadMesh = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 8, 6), beadMat, beads.length);
  beads.forEach((b, i) => beadMesh.setMatrixAt(i, m.makeScale(b.s, b.s * .82, b.s).setPosition(b.p)));
  beadMesh.frustumCulled = false; group.add(beadMesh);

  // Baubles, placed by eye: [x, y, radius, colour]
  const RED = '#b8292c', GOLD = '#d3963b', CREAM = '#efe0cb', BLUE = '#6f9fc4', ROSE = '#c9717a';
  const balls = [
    [-.36, 3.98, .19, GOLD], [.42, 3.86, .125, ROSE], [.92, 4.02, .13, GOLD], [-1.0, 3.72, .15, RED], [.10, 4.98, .09, BLUE],
    [-.12, 3.02, .17, CREAM], [.98, 3.12, .125, BLUE], [-1.38, 2.62, .19, RED], [1.12, 2.30, .24, GOLD], [.02, 2.34, .145, CREAM],
    [-1.92, 1.74, .16, GOLD], [.66, 1.90, .11, BLUE], [2.02, 1.92, .15, ROSE], [-.78, 1.40, .18, GOLD], [.74, 1.02, .23, CREAM], [-.26, 1.04, .15, RED], [1.70, 1.22, .15, GOLD], [2.32, 1.14, .15, RED], [-1.62, 1.12, .12, CREAM]
  ];
  const ballMesh = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 24, 18), P.solid('#ffffff', { gloss: 1 }), balls.length);
  const capMesh = new THREE.InstancedMesh(new THREE.CylinderGeometry(.30, .34, .34, 10), P.solid('#c99a4a', { gloss: .5 }), balls.length);
  const colour = new THREE.Color();
  balls.forEach(([x, y, r, c], i) => {
    const p = spot(x, y, 1.05); p.z += r * .5;
    ballMesh.setMatrixAt(i, m.makeScale(r, r, r).setPosition(p)); ballMesh.setColorAt(i, colour.set(c));
    capMesh.setMatrixAt(i, m.makeScale(r, r, r).setPosition(p.x, p.y + r * 1.08, p.z));
  });
  ballMesh.frustumCulled = capMesh.frustumCulled = false; group.add(ballMesh, capMesh);

  // Warm lights: steady, with a few that breathe slowly.
  const lights = [];
  for (let i = 0; i < 18; i++) {
    const t = .04 + .88 * ((i + .5) / 18), y = TREE.foot + (TREE.top - TREE.foot) * t, R = treeRadius(t);
    lights.push(spot(Math.sin(i * 2.4) * R * .84, y, 1.08));
  }
  const lg = new THREE.BufferGeometry().setFromPoints(lights);
  lg.setAttribute('seed', new THREE.Float32BufferAttribute(lights.map((_, i) => i), 1));
  const lightMat = P.material({ uMap: { value: glowTex }, uPx: { value: 1 }, uGlow: glowAmount }, `
    attribute float seed; uniform float uTime, uPx; varying float vA;
    void main(){ vA = mod(seed, 4.) < 1. ? .72 + .28 * sin(uTime * (.8 + mod(seed, 3.) * .2) + seed * 2.) : .8;
      vec4 v = modelViewMatrix * vec4(position, 1.); gl_Position = projectionMatrix * v; gl_PointSize = uPx * .26 / -v.z; }`, `
    uniform sampler2D uMap; uniform float uHaze, uGlow; varying float vA;
    void main(){ float a = texture2D(uMap, gl_PointCoord).a; float d = length(gl_PointCoord - .5);
      vec3 c = mix(vec3(1.,.70,.32), vec3(1.,.93,.70), smoothstep(.12, .05, d));
      float k = max(a * .40, smoothstep(.095, .06, d)) * vA * uGlow * (1. - uHaze); gl_FragColor = vec4(c * k, k * .75); }`,
    { transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor });
  const lightPts = new THREE.Points(lg, lightMat); lightPts.frustumCulled = false; lightPts.renderOrder = 4; group.add(lightPts);

  // Star: ten folded facets, each lit or in shade.
  const star = (() => {
    const pos = [], pts = [];
    for (let i = 0; i < 10; i++) { const a = Math.PI / 2 + i * Math.PI / 5, r = i % 2 ? .175 : .43; pts.push([Math.cos(a) * r, Math.sin(a) * r]); }
    for (const s of [1, -1]) for (let i = 0; i < 10; i++) {
      const a = pts[i], b = pts[(i + 1) % 10], tri = [[0, 0, .13 * s], [a[0], a[1], 0], [b[0], b[1], 0]]; if (s < 0) tri.reverse();
      for (const p of tri) pos.push(...p);
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.computeVertexNormals();
    const mesh = new THREE.Mesh(g, P.solid('#e2ab52')); mesh.position.set(0, TREE.top + .46, .1); mesh.rotation.z = .04; return mesh;
  })();
  group.add(star);
  return { group, sway, glow: glowAmount, lightMat, top: TREE.top + .9 };
}

// ---- 13_scene.js ----
// The room: wall, snow, tree, presents, snowfall, and the camera that moves between screens.

const STAGE = [0, 0, 5.2];       // where a present is made, wrapped and opened
const FOV = 22;
const ease = t => t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
const easeOut = t => 1 - Math.pow(1 - t, 3);
const clamp01 = t => Math.max(0, Math.min(1, t));

// Places under the tree, filled in this order: [x, z, turn, scale]
const SLOTS = [
  [-1.52, 2.35, .42, .98], [1.12, 2.45, .30, .9], [-.42, 2.95, .22, .68], [2.12, 2.15, .52, .84], [-2.42, 1.75, .55, .86], [.36, 1.75, .16, .88],
  [1.86, 3.05, .24, .6], [-2.12, 3.15, .3, .58], [1.02, 3.55, .46, .5], [-.62, 1.65, .3, .8], [2.72, 1.35, .3, .8], [-1.22, 3.45, .12, .5]
];
const MAIL_SEAT = [.18, 3.95, -.38, .66];     // front and centre: a gift with your name on it
// The room's own presents, so the tree is never bare. Real gifts take their places.
const SCENERY = ['0201', '0110', '1200', '0020', '2310'].map(s => unpackStyle(s));

function createScene(THREE, canvas, opts) {
  THREE.ColorManagement.enabled = false;
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
  renderer.setClearColor('#7d7296', 1);
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(FOV, 1, 1, 120);
  const P = createPaint(THREE), kit = createGiftKit(THREE, P, opts.raster);
  let seed = 20261225; const rand = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
  const still = !!opts.still;

  // ---- room ---------------------------------------------------------------------------
  const wall = new THREE.Mesh(new THREE.PlaneGeometry(60, 40), P.material({}, `
    varying vec3 vW; void main(){ vec4 w = modelMatrix * vec4(position,1.); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`, `
    uniform vec3 uHazeColour; uniform float uHaze; varying vec3 vW;
    void main(){
      float x = vW.x, y = vW.y; float n = fbm(vW.xy * .35);
      vec3 cool = mix(vec3(.560,.530,.690), vec3(.455,.415,.555), smoothstep(1., 9.5, y));
      vec3 warm = mix(vec3(.735,.585,.615), vec3(.470,.405,.505), smoothstep(.5, 8.5, y));
      vec3 c = mix(warm, cool, smoothstep(-5.5, 2.4, x + (n - .5) * 2.));
      float panel = smoothstep(.0, .02, x + .62);                    // the wall steps back here
      c *= mix(.93, 1.03, panel);
      c *= 1. - .10 * smoothstep(.05, .0, abs(x + 2.75)) ;           // a seam
      float rail = smoothstep(.0,.02, abs(y - 2.55) - .045);
      c = mix(c * vec3(1.07,1.06,1.05), c, max(rail, 1. - panel));
      // the tree's shadow falls to the right
      float edge = (6.3 - y) * .42 + (n - .5) * 1.0 + (noise(vec2(y * 3., 2.)) - .5) * .5;
      float sh = smoothstep(-.05, .10, edge - abs(x - 1.9)) * smoothstep(-.6, .6, x);
      c = mix(c, c * vec3(.80,.82,.95), sh * .55);
      c += (fbm(vW.xy * 1.7) - .5) * .022;
      gl_FragColor = vec4(mix(c, uHazeColour, uHaze * .75), 1.);
    }`)); wall.position.set(0, 10, -4.4); scene.add(wall);

  const pool = { value: 0 };
  const groundGeo = new THREE.PlaneGeometry(44, 46, 110, 120).rotateX(-Math.PI / 2);
  { // a soft bank of snow against the wall, flat where presents stand
    const p = groundGeo.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), z = p.getZ(i) + 18; p.setZ(i, z);
      const bank = Math.max(0, 1 - Math.abs(z + 3.4) / 1.9);
      p.setY(i, bank * bank * (.30 + .12 * Math.sin(x * 1.3) + .07 * Math.sin(x * 3.1 + 1)));
    }
  }
  const ground = new THREE.Mesh(groundGeo, P.material({ uPool: pool }, `
    varying vec3 vW; void main(){ vW = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }`, `
    uniform float uPool, uHaze; uniform vec3 uHazeColour; varying vec3 vW;
    void main(){
      vec2 p = vW.xz; float streak = fbm(vec2(p.x * .55 + 4., p.y * 1.9)), fine = fbm(vec2(p.x * 1.6, p.y * 5.5) + 9.);
      float band = smoothstep(-4.6, -1.2, p.y) * (1. - smoothstep(2.6, 5.4, p.y));
      float d = length((p - vec2(${STAGE[0].toFixed(1)}, ${(STAGE[2] + .15).toFixed(2)})) * vec2(.62, 1.05));
      band = max(band, (1. - smoothstep(.7, 1.9, d)) * uPool);
      float v = band + (streak - .5) * .95 + (fine - .5) * .28;
      vec3 shade = mix(vec3(.715,.680,.830), vec3(.645,.655,.835), smoothstep(3.5, 12., p.y + (streak - .5) * 4.)) + (fine - .5) * .05;
      vec3 c = mix(shade, vec3(.880,.755,.740), smoothstep(.40, .47, v));
      c = mix(c, vec3(.965,.875,.765), smoothstep(.52, .56, v));
      c = mix(c, vec3(.992,.948,.835), smoothstep(.64, .70, v));
      // the tree's own shade on the snow, leaning away from the light
      vec2 q = (p - vec2(.75, .2)) / vec2(2.7, 1.5); float t = 1. - smoothstep(.80, .92, length(q) + (fine - .5) * .35);
      c = mix(c, vec3(.590,.555,.755), t * .80);
      c += (hash(floor(p * 60.)) - .5) * .012;
      gl_FragColor = vec4(mix(c, uHazeColour, uHaze * .15 * smoothstep(3., -3., p.y)), 1.);
    }`)); scene.add(ground);

  const tree = createTree(THREE, P, rand, kit.glowTex); scene.add(tree.group);
  tree.sway.value = still ? 0 : 1;

  // ---- snowfall: few, slow ---------------------------------------------------------------
  const FLAKES = 80, fp = new Float32Array(FLAKES * 3), fs = new Float32Array(FLAKES);
  for (let i = 0; i < FLAKES; i++) { fp.set([(rand() - .5) * 11, rand() * 11, -3 + rand() * 11], i * 3); fs[i] = i < 7 ? .15 + rand() * .07 : .035 + rand() * .045; }
  const fg = new THREE.BufferGeometry(); fg.setAttribute('position', new THREE.BufferAttribute(fp, 3)); fg.setAttribute('size', new THREE.BufferAttribute(fs, 1));
  const snowMat = P.material({ uMap: { value: kit.glowTex }, uPx: { value: 1 }, uFall: { value: 0 } }, `
    attribute float size; uniform float uPx, uFall; varying float vA;
    void main(){ vec3 p = position; float s = 1. + fract(p.x * 7.) * .8;
      p.y = mod(p.y - uFall * .26 * s, 11.) - .2; p.x += sin(uFall * .3 * s + p.z * 4.) * .28;
      vA = (size > .12 ? .42 : .85) * smoothstep(-.1, .5, p.y);
      vec4 v = modelViewMatrix * vec4(p, 1.); gl_Position = projectionMatrix * v; gl_PointSize = uPx * size * 2. / -v.z; }`, `
    uniform sampler2D uMap; varying float vA; void main(){ gl_FragColor = vec4(1., .97, .93, texture2D(uMap, gl_PointCoord).a * vA); }`,
    { transparent: true, depthWrite: false });
  const snow = new THREE.Points(fg, snowMat); snow.frustumCulled = false; snow.renderOrder = 6; scene.add(snow);

  // ---- tweens ------------------------------------------------------------------------------
  const tweens = new Set(); let hurry = false;
  function tween(ms, step, curve = ease) {
    return new Promise(resolve => {
      const t = { at: 0, ms: Math.max(1, hurry ? 1 : still ? Math.min(ms, 160) : ms), step, curve, resolve }; step(0); tweens.add(t);
    });
  }
  function runTweens(dt) {
    for (const t of [...tweens]) {
      t.at += dt; const k = clamp01(t.at / t.ms); t.step(t.curve(k), k);
      if (k >= 1) { tweens.delete(t); t.resolve(); }
    }
  }
  const finishTweens = () => { for (let i = 0; i < 40 && tweens.size; i++) runTweens(1e6); };

  // ---- camera: "show this box of world inside this rectangle of screen" -----------------------
  let W = 1, H = 1, dpr = 1, shot = null, from = null, blend = 1, blendMs = 900;
  const cam = { c: new THREE.Vector3(), upp: .02, dx: 0, dy: 0, pitch: 0, yaw: 0, haze: 0, pool: 0 };
  function solve(s) {
    const r = s.rect(W, H), upp = Math.max(s.w / Math.max(1, r.w), s.h / Math.max(1, r.h));
    let dy = r.y + r.h / 2 - H / 2;
    if (s.sit) dy += (r.h - s.h / upp) / 2;             // stand on the bottom edge of the rectangle
    return { c: new THREE.Vector3(...s.c), upp, dx: r.x + r.w / 2 - W / 2, dy, pitch: s.pitch, yaw: s.yaw || 0, haze: s.haze || 0, pool: s.pool || 0 };
  }
  function show(next, ms = 950) {
    from = shot ? Object.assign({}, cam, { c: cam.c.clone() }) : null; shot = next; blendMs = still ? 1 : ms; blend = from ? 0 : 1;
    placeCamera(0);
  }
  function placeCamera(dt) {
    if (!shot) return;
    if (blend < 1) blend = Math.min(1, blend + dt / blendMs);
    const to = solve(shot), k = ease(blend), f = from || to, mix = (a, b) => a + (b - a) * k;
    cam.c.lerpVectors(f.c, to.c, k); cam.upp = Math.exp(mix(Math.log(f.upp), Math.log(to.upp)));
    for (const n of ['dx', 'dy', 'pitch', 'yaw', 'haze', 'pool']) cam[n] = mix(f[n], to[n]);
    const dist = H * cam.upp / 2 / Math.tan(FOV * Math.PI / 360);
    const sway = still ? 0 : Math.sin(P.time.value * .16) * .012;
    camera.position.set(cam.c.x + Math.sin(cam.yaw + sway) * Math.cos(cam.pitch) * dist, cam.c.y + Math.sin(cam.pitch) * dist, cam.c.z + Math.cos(cam.yaw + sway) * Math.cos(cam.pitch) * dist);
    camera.lookAt(cam.c); camera.aspect = W / H; camera.near = Math.max(.5, dist * .3); camera.far = dist + 40;
    camera.setViewOffset(W, H, -cam.dx, -cam.dy, W, H); camera.updateMatrixWorld();
    P.haze.value = cam.haze; pool.value = cam.pool;
    const px = H * dpr / (2 * Math.tan(FOV * Math.PI / 360)); snowMat.uniforms.uPx.value = px; tree.lightMat.uniforms.uPx.value = px * 2;
  }
  const v3 = new THREE.Vector3(), b3 = new THREE.Box3();
  function toScreen(p) { v3.copy(p).project(camera); return { x: (v3.x + 1) / 2 * W, y: (1 - v3.y) / 2 * H }; }
  function screenBox(g) {
    const b = BOX[g.style.shape], hw = b.w / 2 + .06, hd = b.d / 2 + .06, top = b.h + b.lid + .3; g.group.updateMatrixWorld();
    let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9; const q = new THREE.Vector3();
    for (const x of [-hw, hw]) for (const y of [0, top]) for (const z of [-hd, hd]) { const s = toScreen(q.set(x, y, z).applyMatrix4(g.group.matrixWorld)); x0 = Math.min(x0, s.x); x1 = Math.max(x1, s.x); y0 = Math.min(y0, s.y); y1 = Math.max(y1, s.y); }
    return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
  }

  // ---- presents under the tree -----------------------------------------------------------------
  const pile = new Map();    // slot -> { id, gift, mine }
  function seat(gift, i) { const s = SLOTS[i]; gift.group.position.set(s[0], 0, s[1]); gift.group.rotation.y = s[2]; gift.group.scale.setScalar(s[3]); }
  // Gifts keep their place for as long as they exist; newcomers take the next free one.
  function syncPile(gifts) {
    const want = new Map(gifts.map(g => [g.id, g]));
    for (const [slot, e] of [...pile]) if (e.id && !want.has(e.id)) { e.gift.dispose(); pile.delete(slot); }
    const seated = new Set([...pile.values()].map(e => e.id));
    for (const g of gifts) {
      if (seated.has(g.id)) continue;
      const slot = freeSlot(); if (slot < 0) break;
      const gift = kit.build(g.style); seat(gift, slot); scene.add(gift.group); pile.set(slot, { id: g.id, gift });
    }
    SCENERY.forEach((style, i) => {
      if (pile.has(i)) return;
      const gift = kit.build(style); seat(gift, i); scene.add(gift.group); pile.set(i, { id: null, gift });
    });
  }
  // While the collection is laid out in front, the same presents leave their places under the tree.
  let tucked = 0;
  function tuck(on) {
    const from = tucked, to = on ? 1 : 0; if (from === to) return;
    tween(300, k => { tucked = from + (to - from) * k; for (const [slot, e] of pile) { const s = SLOTS[slot][3] * (1 - tucked); e.gift.group.visible = s > .01; e.gift.group.scale.setScalar(Math.max(.001, s)); } });
  }
  function freeSlot() {
    for (let i = 0; i < SLOTS.length; i++) {
      const e = pile.get(i);
      if (e && e.id) continue;
      if (e) { e.gift.dispose(); pile.delete(i); }
      return i;
    }
    return -1;
  }
  // The oldest gift addressed to this person.
  let mail = null;
  function setMail(g) {
    if (mail && g && mail.id === g.id) return;
    if (mail) { mail.gift.dispose(); mail = null; }
    if (!g) return;
    const gift = kit.build(g.style), s = MAIL_SEAT; gift.group.position.set(s[0], 0, s[1]); gift.group.rotation.y = s[2];
    scene.add(gift.group); mail = { id: g.id, gift }; tween(600, k => gift.group.scale.setScalar(Math.max(.001, s[3] * k)), easeOut);
  }
  async function mailToStage() {
    if (!mail) return; const g = mail.gift; mail = null; setHero(g);
    const a = g.group.position.clone(), s0 = g.group.scale.x, r0 = g.group.rotation.y;
    await tween(900, k => { g.group.position.set(a.x + (STAGE[0] - a.x) * k, Math.sin(Math.PI * k) * .25, a.z + (STAGE[2] - a.z) * k); g.group.scale.setScalar(s0 + (1 - s0) * k); g.group.rotation.y = r0 + (HERO_YAW - r0) * k; });
  }

  // ---- the present on stage ----------------------------------------------------------------------
  let hero = null; const nudge = { yaw: 0, v: 0, hop: 0, hv: 0, bow: 0, bv: 0 };
  const HERO_YAW = -.5;
  function setHero(gift) { if (hero && hero !== gift) hero.dispose(); hero = gift; gift.clear(true); }
  function makeHero(style) {
    const g = kit.build(style); setHero(g); g.group.position.set(...STAGE); g.group.rotation.y = HERO_YAW; scene.add(g.group);
    tween(520, k => g.group.scale.setScalar(.86 + .14 * k), easeOut);
    return g;
  }
  function restyle(style, what) {
    if (!hero) return; hero.set(style, still);
    if (still) return;
    nudge.v += what === 'ribbon' ? .5 : 1.1; if (what === 'shape') nudge.hv += .5; if (what === 'ribbon' || what === 'shape') nudge.bv += 2.4;
  }
  const spring = (x, v, dt, k, c) => { v += (-k * x - c * v) * dt; return [x + v * dt, v]; };

  function removeHero() { if (hero) { hero.dispose(); hero = null; } }

  // Community placement: from the stage, over the snow, down into its own place.
  async function heroToPile(id) {
    const g = hero; if (!g) return; hero = null;
    g.setTag(null);
    let slot = freeSlot(); if (slot < 0) { slot = 8; pile.get(slot).gift.dispose(); }   // full: it stands in front of an older one
    const a = g.group.position.clone(), ry = g.group.rotation.y, s0 = g.group.scale.x;
    pile.set(slot, { id, gift: g }); const s = SLOTS[slot];
    await tween(1500, k => {
      const lift = Math.sin(Math.PI * Math.min(1, k * 1.02)) * .55;
      g.group.position.set(a.x + (s[0] - a.x) * k, Math.max(0, lift), a.z + (s[1] - a.z) * k); g.group.rotation.y = ry + (s[2] - ry) * k; g.group.scale.setScalar(s0 + (s[3] - s0) * k);
      g.shadow.visible = lift < .06;
    });
    g.shadow.visible = true; g.clear(false);
  }
  // Direct gift: a small lift, then away up and to the right, past the tree.
  async function heroAway() {
    const g = hero; if (!g) return; hero = null; g.shadow.visible = false;
    const a = g.group.position.clone(), ry = g.group.rotation.y;
    await tween(420, k => { g.group.position.y = a.y + .28 * k; });
    await tween(1150, k => {
      g.group.position.set(a.x + 5.2 * k * k, a.y + .28 + 7.4 * k * (.35 + .65 * k), a.z - 7 * k); g.group.rotation.y = ry + .7 * k; g.group.scale.setScalar(1 - .5 * k);
    }, t => t * t * (3 - 2 * t));
    g.dispose();
  }

  // ---- the open collection --------------------------------------------------------------------------
  let shelf = [];
  function clearShelf() { for (const e of shelf) e.gift.dispose(); shelf = []; }
  // Three across, on the snow in front of the tree.
  function fillShelf(gifts) {
    clearShelf(); const n = gifts.length, cols = Math.min(3, n), rows = Math.ceil(n / 3);
    gifts.forEach((g, i) => {
      const row = Math.floor(i / 3), inRow = Math.min(3, n - row * 3), col = i % 3;
      const gift = kit.build(g.style); gift.clear(true); gift.group.position.set((col - (inRow - 1) / 2) * 1.62, 0, STAGE[2] + (row - (rows - 1) / 2) * 2.62);
      gift.group.rotation.y = -.42 + ((i * 7) % 5) * .05; scene.add(gift.group); shelf.push({ id: g.id, gift });
      tween(420 + i * 45, (k, t) => { const u = easeOut(clamp01((t * (420 + i * 45) - i * 45) / 420)); gift.group.scale.setScalar(Math.max(.001, .9 * u)); }, t => t);
    });
    return { cols, rows };
  }
  async function shelfToStage(id) {
    const e = shelf.find(x => x.id === id); if (!e) return;
    const rest = shelf.filter(x => x !== e); shelf = []; setHero(e.gift);
    const g = e.gift.group, a = g.position.clone(), s0 = g.scale.x, r0 = g.rotation.y;
    tween(260, k => { for (const x of rest) x.gift.group.scale.setScalar(Math.max(.001, .9 * (1 - k))); }).then(() => { for (const x of rest) x.gift.dispose(); });
    await tween(760, k => { g.position.set(a.x + (STAGE[0] - a.x) * k, Math.sin(Math.PI * k) * .22, a.z + (STAGE[2] - a.z) * k); g.scale.setScalar(s0 + (1 - s0) * k); g.rotation.y = r0 + (HERO_YAW - r0) * k; });
  }

  // Ribbon loosens, lid lifts, light comes up. About 1.3 s; resolves when the card may rise.
  async function unwrap(onRibbon, onLid) {
    const g = hero; if (!g) return; g.addGlow(); const b = BOX[g.style.shape];
    await tween(180, () => {});
    onRibbon && onRibbon();
    await tween(460, k => {
      g.bow.rotation.set(0, .5 * k, -.18 * k); g.bow.scale.set(1 + .28 * k, 1 - .55 * k, 1 + .28 * k); g.bow.position.set(.12 * k, b.lid, .1 * k);
      const loose = 1 + .07 * Math.sin(Math.PI * Math.min(1, k * 1.2)); g.wrap.scale.set(loose, 1, loose); g.lidBands.scale.set(loose, 1, loose);
    });
    onLid && onLid();
    tween(300, k => { g.bow.scale.setScalar(Math.max(.001, 1 - k)); g.wrap.scale.set(1.03 + .1 * k, 1 - k * .999, 1.03 + .1 * k); }).then(() => { g.wrap.visible = false; g.bow.visible = false; });
    await tween(760, k => {
      // up, back, and down to lean behind the box
      const back = ease(clamp01((k - .22) / .78)), rest = b.d * .5 - .06;
      g.lid.position.set(0, (b.h + .42 * easeOut(clamp01(k / .45))) * (1 - back) + rest * back, -(b.d * .5 + .34) * back); g.lid.rotation.set(-.16 * Math.sin(Math.PI * clamp01(k * 2)) - 1.32 * back, 0, 0);
      g.glow.set(clamp01(k * 1.4));
    }, t => t);
  }

  // ---- frame ---------------------------------------------------------------------------------------
  function frame(dtMs) {
    const dt = Math.min(dtMs, 60), s = dt / 1000;
    if (!still) { P.time.value += s; snowMat.uniforms.uFall.value += s; tree.glow.value = 1 + .06 * Math.sin(P.time.value * .5); }
    runTweens(dt); placeCamera(dt);
    if (hero) {
      hero.settle(1 - Math.exp(-s * 11));
      for (let i = 0; i < 2; i++) {
        [nudge.yaw, nudge.v] = spring(nudge.yaw, nudge.v, s / 2, 60, 13); [nudge.hop, nudge.hv] = spring(nudge.hop, nudge.hv, s / 2, 150, 21); [nudge.bow, nudge.bv] = spring(nudge.bow, nudge.bv, s / 2, 190, 19);
      }
      hero.box.rotation.y = nudge.yaw; hero.box.scale.set(1 - nudge.hop * .4, 1 + nudge.hop, 1 - nudge.hop * .4); hero.bow.rotation.y = hero.glow && hero.glow.holder.visible ? hero.bow.rotation.y : nudge.bow;
    }
    renderer.render(scene, camera);
  }
  function resize(w, h, ratio) { W = w; H = h; dpr = Math.min(2, ratio || 1); renderer.setPixelRatio(dpr); renderer.setSize(w, h, false); placeCamera(0); }
  function dispose() { tweens.clear(); scene.traverse(o => { if (o.geometry) o.geometry.dispose(); }); P.dispose(); kit.glowTex.dispose(); renderer.dispose(); }

  return {
    frame, resize, dispose, show, tween, finishTweens, syncPile, tuck, setMail, mailToStage, makeHero, restyle, removeHero, heroToPile, heroAway, fillShelf, clearShelf, shelfToStage, unwrap, screenBox,
    get hero() { return hero; }, get shelf() { return shelf; }, get mail() { return mail; }, set hurry(v) { hurry = v; if (v) finishTweens(); }, pile, treeTop: tree.top, renderer
  };
}

// ---- 20_sound.js ----
// Four small sounds, synthesised: paper, ribbon, a chime when a gift is sent, a reveal.
function createSound(ctx) {
  let ac = null, out = null, muted = false;
  try { muted = !!(ctx.storage && ctx.storage.get('muted')); } catch (e) { /* preference only */ }
  function unlock() {
    if (ac) { if (ac.state === 'suspended') ac.resume().catch(() => {}); return; }
    try {
      const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
      ac = new AC(); out = ac.createGain(); out.gain.value = muted ? 0 : .5; out.connect(ac.destination);
      if (ac.state === 'suspended') ac.resume().catch(() => {});
      ctx.onDestroy(() => { try { ac.close(); } catch (e) { /* already closed */ } });
    } catch (e) { ac = null; }
  }
  let noiseBuf = null;
  function noise(at, len, f0, f1, q, gain) {
    if (!noiseBuf) { noiseBuf = ac.createBuffer(1, ac.sampleRate, ac.sampleRate); const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (.5 + .5 * Math.sin(i * .011) * Math.sin(i * .0037)); }
    const s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain(), t = ac.currentTime + at;
    s.buffer = noiseBuf; f.type = 'bandpass'; f.Q.value = q; f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(f1, t + len);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(gain, t + len * .18); g.gain.exponentialRampToValueAtTime(.0008, t + len);
    s.connect(f).connect(g).connect(out); s.start(t, Math.random() * .4, len + .02);
  }
  function bell(at, freq, len, gain) {
    const t = ac.currentTime + at;
    for (const [m, a, l] of [[1, 1, 1], [2.76, .22, .45], [5.4, .07, .22]]) {
      const o = ac.createOscillator(), g = ac.createGain(); o.frequency.value = freq * m;
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(gain * a, t + .006); g.gain.exponentialRampToValueAtTime(.0006, t + len * l);
      o.connect(g).connect(out); o.start(t); o.stop(t + len * l + .02);
    }
  }
  const play = fn => { if (ac && !muted && ac.state !== 'closed') { try { fn(); } catch (e) { /* silence is fine */ } } };
  return {
    unlock,
    paper: () => play(() => { noise(0, .13, 2400, 1500, .8, .16); noise(.05, .09, 3600, 2600, 1.2, .07); }),
    ribbon: () => play(() => noise(0, .30, 1800, 5200, 2.4, .10)),
    lid: () => play(() => { noise(0, .34, 700, 1500, .9, .16); }),
    chime: () => play(() => { bell(0, 1046.5, 1.5, .10); bell(.13, 1568, 1.8, .08); }),
    reveal: () => play(() => { bell(0, 523.25, 2.2, .09); bell(.11, 783.99, 2.2, .07); bell(.24, 1318.5, 2.4, .055); }),
    get muted() { return muted; },
    toggle() { muted = !muted; if (out) out.gain.value = muted ? 0 : .5; try { ctx.storage.set('muted', muted); } catch (e) { /* preference only */ } return muted; }
  };
}

// ---- 30_view.js ----
// Interface. One root, five screens. Every screen is a column with an empty .space in it:
// the scene frames its subject inside that space, so controls and present never overlap.

const CSS = `
.gr{--cream:#fff3dc;--ink:#33213b;--soft:#46365a;--red:#a5262b;--green:#2c5639;font-family:'Nunito Sans',system-ui,-apple-system,'Segoe UI',sans-serif;color:var(--ink);-webkit-text-size-adjust:100%;-webkit-tap-highlight-color:transparent;user-select:none;-webkit-user-select:none;overflow:hidden}
.gr *{box-sizing:border-box;margin:0}
.gr button,.gr input,.gr textarea{font:inherit;color:inherit;background:none;border:0;border-radius:0;padding:0;outline:none;-webkit-appearance:none;appearance:none}
.gr button{cursor:pointer;touch-action:manipulation}
.gr button:focus-visible,.gr input:focus-visible{outline:2px solid var(--ink);outline-offset:3px}
.gr-s{position:absolute;inset:0;display:flex;flex-direction:column;padding:calc(var(--t) + 8px) 24px calc(var(--b) + 8px);opacity:0;visibility:hidden;transition:opacity .28s ease,visibility 0s .28s;pointer-events:none}
.gr-s.on{opacity:1;visibility:visible;transition:opacity .42s ease .18s,visibility 0s}
.gr-s.on button,.gr-s.on input,.gr-s.on textarea,.gr-s.on .card{pointer-events:auto}
.gr:before{content:'';position:absolute;inset:0 0 auto;height:46%;background:linear-gradient(rgba(62,50,88,.86),rgba(62,50,88,.62) 45%,rgba(62,50,88,0));opacity:0;transition:opacity .6s ease}
.gr.near:before{opacity:1}
.gr-s>*{width:100%;max-width:440px;margin-left:auto;margin-right:auto;flex:none}
.gr .space{flex:1 1 0;min-height:0}
.gr h1,.gr h2{font-family:'DM Serif Display',Georgia,serif;font-weight:400;color:var(--cream);text-align:center;text-wrap:balance;letter-spacing:.002em}
.gr h1{font-size:clamp(29px,9.2vw,42px);line-height:1.08}
.gr h2{font-size:clamp(23px,7vw,31px);line-height:1.12}
.gr p{font-size:16px;line-height:1.4}
.gr .sub{color:var(--cream);text-align:center;margin-top:8px;text-wrap:balance}
.gr .bar{height:44px;display:flex;align-items:center;justify-content:space-between}
.gr .back{height:44px;padding:0 14px 0 0;color:var(--cream);font-weight:700;font-size:15px;display:flex;align-items:center;gap:8px}
.gr .back svg{width:20px;height:20px}
.gr .btn{height:52px;border-radius:6px;font-weight:700;font-size:14px;letter-spacing:.07em;text-transform:uppercase;color:var(--cream);background:var(--red);transition:background .15s,transform .1s,opacity .2s}
.gr .btn.g{background:var(--green)}
.gr .btn:active{transform:translateY(2px);background:#84191f}
.gr .btn.g:active{background:#1e4029}
.gr .btn:disabled{opacity:.5;transform:none}
.gr .btn+.btn{margin-top:10px}
.gr .link{height:46px;font-weight:700;font-size:16px;color:var(--ink);display:flex;align-items:center;justify-content:center;gap:10px}
.gr .link span{font-weight:400;color:var(--soft)}
.gr .link:active{opacity:.6}
.gr .mute{position:absolute;right:14px;top:calc(var(--t) + 8px);width:44px;height:44px;display:grid;place-items:center;color:var(--cream);z-index:3;pointer-events:auto}
.gr .mute svg{width:22px;height:22px}
.gr .land h1{margin-top:36px}
.gr .land h1.said{font-size:clamp(25px,7.6vw,34px);line-height:1.14}
.gr .land .sub{min-height:24px}
.gr .share{height:44px;margin-top:0;color:var(--cream);font-weight:700;font-size:16px;text-decoration:underline;text-underline-offset:4px;text-decoration-thickness:1px}
.gr .rows{margin-bottom:14px}
.gr .row{display:flex;align-items:center;height:50px}
.gr .row+.row{border-top:1px solid rgba(51,33,59,.16)}
.gr .row b{width:clamp(60px,19vw,74px);flex:none;font-size:14px;font-weight:400;color:var(--soft)}
.gr .opts{flex:1;display:flex;justify-content:space-between}
.gr .opt{flex:1;height:48px;font-size:15px;font-weight:400;position:relative;text-align:center;white-space:nowrap}
.gr .opt[aria-checked=true]{font-weight:700}
.gr .opt[aria-checked=true]:after{content:'';position:absolute;left:50%;bottom:7px;width:20px;height:2px;margin-left:-10px;background:var(--red)}
.gr .opt:active{opacity:.6}
.gr .sw{flex:1;height:48px;display:grid;place-items:center}
.gr .sw i{width:30px;height:30px;border-radius:50%;box-shadow:0 0 0 2px transparent;transition:box-shadow .15s,transform .15s}
.gr .sw[aria-checked=true] i{box-shadow:0 0 0 3px #b6b0d6,0 0 0 5px var(--ink)}
.gr .sw:active i{transform:scale(.9)}
.gr .note{position:relative;background:#fdf4e1;border-radius:4px;padding:14px 16px 24px}
.gr textarea{display:block;width:100%;height:104px;resize:none;font-family:'DM Serif Display',Georgia,serif;font-size:20px;line-height:26px;user-select:text;-webkit-user-select:text;touch-action:pan-y}
.gr textarea::placeholder,.gr input::placeholder{color:#776579;opacity:1}
.gr .count{position:absolute;right:14px;bottom:6px;font-size:13px;color:#6b5a70;font-variant-numeric:tabular-nums}
.gr .field{display:flex;align-items:center;height:50px;border-bottom:1px solid rgba(51,33,59,.28)}
.gr .field label,.gr .field b{width:56px;font-size:15px;font-weight:400;color:var(--soft);flex:none}
.gr .field input{flex:1;min-width:0;height:48px;font-size:17px;font-weight:700;user-select:text;-webkit-user-select:text;touch-action:manipulation}
.gr .field:focus-within{border-color:var(--ink)}
.gr .field input:focus-visible{outline:none}
.gr .who{flex:1;min-width:0;font-size:17px;font-weight:700;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.gr .tog{height:48px;display:flex;align-items:center;gap:10px;font-size:15px;color:var(--ink)}
.gr .tog i{width:42px;height:24px;border-radius:12px;background:rgba(51,33,59,.30);position:relative;transition:background .18s}
.gr .tog i:after{content:'';position:absolute;left:3px;top:3px;width:18px;height:18px;border-radius:50%;background:#fff8ea;transition:transform .18s}
.gr .tog[aria-checked=true] i{background:var(--green)}
.gr .tog[aria-checked=true] i:after{transform:translateX(18px)}
.gr .err{overflow-wrap:anywhere;min-height:22px;font-size:15px;line-height:21px;font-weight:700;color:#7d1420;margin:6px 0 8px}
.gr .err button{font-weight:700;text-decoration:underline;text-underline-offset:3px;padding:8px 2px;margin:-8px 0}
.gr .err:empty{min-height:14px;margin:0 0 4px}
.gr .to{text-align:center;overflow-wrap:anywhere;font-size:17px;font-weight:700;margin-bottom:14px;min-height:24px}
.gr .hits{position:absolute;inset:0;pointer-events:none;max-width:none!important}
.gr .hit{position:absolute;pointer-events:auto;border-radius:6px}
.gr .foryou{position:absolute;pointer-events:auto;display:flex;align-items:flex-end;justify-content:center;opacity:0;transition:opacity .3s}
.gr .foryou.on{opacity:1}
.gr .foryou span{position:absolute;top:-22px;left:50%;transform:translateX(-50%);background:var(--cream);color:var(--red);font-weight:700;font-size:14px;line-height:28px;padding:0 12px;border-radius:4px;white-space:nowrap}
.gr .foryou span:after{content:'';position:absolute;left:50%;bottom:-5px;margin-left:-6px;border:6px solid transparent;border-top-color:var(--cream);border-bottom:0}
.gr .read .box{min-height:76px}
.gr .card{flex:0 1 auto;min-height:0;display:flex;flex-direction:column;background:#fdf4e1;border-radius:3px;padding:34px 28px 28px;font-family:'DM Serif Display',Georgia,serif;color:#33213b;box-shadow:0 14px 34px rgba(52,34,74,.28);opacity:0;transform:translateY(46vh) scale(.42);transition:none}
.gr .card.up{opacity:1;transform:none;transition:transform .72s cubic-bezier(.2,.8,.25,1),opacity .22s ease}
.gr .card p{font-size:26px;line-height:1.3;white-space:pre-wrap;overflow-wrap:anywhere;user-select:text;-webkit-user-select:text;min-height:0;overflow-y:auto;touch-action:pan-y}
.gr .card.m p{font-size:22px}.gr .card.l p{font-size:19px;line-height:1.36}
.gr .card cite{flex:none;font-style:normal;font-size:17px;margin-top:20px;color:#8b2a30}
.gr .late{opacity:0;transition:none}.gr .late.on{opacity:1;transition:opacity .4s ease .5s}
.gr .skip{position:absolute;left:0;right:0;margin:0 auto;bottom:calc(var(--b) + 8px);height:52px;width:120px;font-weight:700;font-size:16px;color:var(--ink);transition:opacity .2s}
.gr .fatal{align-items:center;justify-content:center;text-align:center}
.gr .fatal .btn{max-width:220px;margin-top:22px}
.gr.short .land h1{margin-top:6px;padding:0 30px;font-size:clamp(23px,7.4vw,30px)}.gr.short .land h1.said{font-size:clamp(20px,6.2vw,26px)}.gr.short h2{font-size:25px}.gr.short textarea{height:78px}.gr.short .row{height:46px}.gr.short .btn{height:48px}.gr.short .card{padding:22px 22px 18px}.gr.short .card cite{margin-top:14px}
.gr.mid .msg .sub{display:none}.gr.mid .card.l p{font-size:17px}
.gr.tiny .card.l p{font-size:15px}.gr.tiny .msg h2{display:none}.gr.tiny textarea{height:52px}.gr.tiny .opt,.gr.tiny .sw{height:40px}.gr.tiny .row{height:42px}
.gr.kbd .msg.on{overflow-y:auto;touch-action:pan-y;pointer-events:auto}
@media (prefers-reduced-motion:reduce){.gr *{transition-duration:.01s!important;transition-delay:0s!important}}
`;
const ICON = {
  back: '<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M12.5 4 6.5 10l6 6"/></svg>',
  sound: '<svg viewBox="0 0 22 22" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M3.5 8.5v5h3.2l4.3 3.6V4.9L6.7 8.5zM14.2 8.2a4 4 0 0 1 0 5.6M16.6 5.6a7.5 7.5 0 0 1 0 10.8"/></svg>',
  mute: '<svg viewBox="0 0 22 22" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M3.5 8.5v5h3.2l4.3 3.6V4.900L6.7 8.500zM14.500 8.700l4.600 4.600M19.100 8.700l-4.600 4.600"/></svg>'
};

function createView(ctx, on) {
  const root = ctx.createRoot({ className: 'gr', layer: 'content', input: 'passthrough' });
  const opt = (group, v, label) => `<button class="opt" role="radio" data-${group}="${v}">${label}</button>`;
  root.innerHTML = `<style>${CSS}</style>
  <button class="mute" data-act="mute"></button>
  <section class="gr-s land" data-s="land">
    <h1></h1><p class="sub" aria-live="polite"></p>
    <div class="space"></div>
    <button class="btn" data-act="direct">Send a gift</button>
    <button class="btn g" data-act="community">Leave a community gift</button>
    <button class="link" data-act="discover"></button>
    <button class="foryou" data-act="mail"><span></span></button>
  </section>
  <section class="gr-s make" data-s="make">
    <div class="bar"><button class="back" data-act="back">${ICON.back}Back</button></div>
    <h2>Create your gift</h2>
    <div class="space"></div>
    <div class="rows">
      <div class="row"><b id="gr-a">Shape</b><div class="opts" role="radiogroup" aria-labelledby="gr-a">${opt('shape', 'square', 'Square')}${opt('shape', 'rectangle', 'Wide')}${opt('shape', 'tall', 'Tall')}</div></div>
      <div class="row"><b id="gr-b">Colour</b><div class="opts" role="radiogroup" aria-labelledby="gr-b">${COLOURS.map(c => `<button class="sw" role="radio" data-colour="${c}" aria-label="${COLOUR_NAMES[c]}"><i style="background:${PAPER[c]}"></i></button>`).join('')}</div></div>
      <div class="row"><b id="gr-c">Pattern</b><div class="opts" role="radiogroup" aria-labelledby="gr-c">${opt('pattern', 'solid', 'Solid')}${opt('pattern', 'stripes', 'Stripes')}${opt('pattern', 'stars', 'Stars')}</div></div>
      <div class="row"><b id="gr-d">Ribbon</b><div class="opts" role="radiogroup" aria-labelledby="gr-d">${opt('ribbon', 'classic', 'Classic')}${opt('ribbon', 'cross', 'Cross')}${opt('ribbon', 'bow', 'Bow')}</div></div>
    </div>
    <button class="btn" data-act="continue">Continue</button>
  </section>
  <section class="gr-s msg" data-s="msg">
    <div class="bar"><button class="back" data-act="back">${ICON.back}Back</button></div>
    <h2>There’s something inside...</h2><p class="sub">Add a little message to your gift.</p>
    <div class="space"></div>
    <div class="note"><textarea maxlength="${MAX_MESSAGE}" aria-label="Your message" enterkeyhint="done"></textarea><span class="count"></span></div>
    <div class="field only-direct"><label for="gr-to">To</label><input id="gr-to" type="text" placeholder="@username" maxlength="41" autocapitalize="none" autocorrect="off" autocomplete="off" spellcheck="false" enterkeyhint="done"></div>
    <div class="field"><b>From</b><span class="who"></span><button class="tog" role="switch" data-act="anon">Anonymous<i></i></button></div>
    <div class="err" role="alert"></div>
    <button class="btn" data-act="wrap">Wrap it up</button>
  </section>
  <section class="gr-s send" data-s="send">
    <div class="bar"><button class="back" data-act="back">${ICON.back}Back</button></div>
    <h2></h2>
    <div class="space"></div>
    <p class="to"></p>
    <div class="err" role="alert"></div>
    <button class="btn" data-act="deliver"></button>
  </section>
  <section class="gr-s find" data-s="find">
    <div class="bar"><button class="back" data-act="back">${ICON.back}Back</button></div>
    <h2></h2><p class="sub" aria-live="polite"></p>
    <div class="space"></div>
    <button class="btn g" data-act="more">Show others</button>
    <div class="hits"></div>
  </section>
  <section class="gr-s open" data-s="open">
    <div class="space"></div>
    <button class="skip" data-act="skip">Skip</button>
  </section>
  <section class="gr-s read" data-s="read">
    <div class="space" style="flex:0 0 52px"></div>
    <div class="card" tabindex="-1"><p></p><cite></cite></div>
    <div class="space box"></div>
    <button class="btn late" data-act="done"></button>
  </section>
  <section class="gr-s fatal" data-s="fatal"><h2>The room didn’t load</h2><p class="sub">Check your connection and try again.</p><button class="btn" data-act="reload">Try again</button></section>`;

  const $ = (s, r = root) => r.querySelector(s), screens = {};
  for (const s of root.querySelectorAll('.gr-s')) screens[s.dataset.s] = s;
  let current = null;
  ctx.listen(root, 'click', e => {
    const b = e.target.closest('button'); if (!b || b.disabled) return;
    on.gesture();
    if (b.dataset.gift) return on.pick(b.dataset.gift);
    for (const k of ['shape', 'colour', 'pattern', 'ribbon']) if (b.dataset[k]) return on.style(k, b.dataset[k]);
    if (b.dataset.act) on.act(b.dataset.act);
  });
  const area = $('textarea'), to = $('#gr-to');
  ctx.listen(area, 'input', () => on.message(area.value));
  ctx.listen(to, 'input', () => on.to(to.value));
  ctx.listen(to, 'keydown', e => { if (e.key === 'Enter') to.blur(); });

  return {
    root, $, screens, area, to,
    get current() { return current; },
    show(name) {
      if (current === name) return; current = name;
      if (document.activeElement && root.contains(document.activeElement)) document.activeElement.blur();
      for (const k of Object.keys(screens)) { screens[k].classList.toggle('on', k === name); screens[k].toggleAttribute('inert', k !== name); }
      root.classList.toggle('near', !!name && name !== 'land' && name !== 'fatal');
      $('.mute').style.display = name === 'fatal' ? 'none' : '';
    },
    near(v) { root.classList.toggle('near', v); },
    space(name, sel = '.space') {
      let r = $(sel, screens[name]).getBoundingClientRect(); const b = root.getBoundingClientRect(), bar = r.height < 44 && $('.bar', screens[name]);
      if (bar) r = bar.getBoundingClientRect();          // keyboard open: the present waits beside Back
      return { x: r.left - b.left, y: r.top - b.top, w: r.width, h: r.height };
    },
    insets(a, height) {
      const free = height - (a.top || 0) - (a.bottom || 0);   // what the host really leaves us, keyboard included
      for (const [k, max] of [['short', 610], ['mid', 540], ['tiny', 480], ['kbd', 400]]) root.classList.toggle(k, free <= max);
      root.style.setProperty('--t', (a.top || 0) + 'px'); root.style.setProperty('--b', (a.bottom || 0) + 'px');
    },
    text(el, t) { if (el.textContent !== t) el.textContent = t; },
    mute(m) { const b = $('.mute'); b.innerHTML = m ? ICON.mute : ICON.sound; b.setAttribute('aria-label', m ? 'Turn sound on' : 'Turn sound off'); },
    style(s) { for (const k of ['shape', 'colour', 'pattern', 'ribbon']) for (const b of root.querySelectorAll(`[data-${k}]`)) b.setAttribute('aria-checked', String(b.dataset[k] === s[k])); }
  };
}

// ---- 40_app.js ----
// The experience: which screen, which present, and what happens when something goes wrong.

window.plethoraBit = {
  meta: { title: 'The Christmas Gift Room', runtime: 'plethora-bit@2' },

  async init(ctx) {
    const still = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
    const raster = (key, width, height, draw) => { const s = ctx.visual.sprite.custom({ seed: key, width, height, maxSize: 512, maxDpr: 1, draw }); return { canvas: s.canvas(0, { key }), dispose: () => s.dispose() }; };
    const haptic = k => { try { ctx.platform.haptic(k); } catch (e) { /* optional */ } };
    const canvas = ctx.createCanvas({ layer: 'background', input: 'auto' });
    canvas.style.background = 'linear-gradient(#6b6082 0%,#857aa0 62%,#fbeed2 66%,#aaa5d2 74%)';
    const sound = createSound(ctx), store = createStore(ctx);
    let scene = null, dead = false, started = false, busy = false, loaded = false, loadFailed = false, page = 0, noticeAt = 0, lastRefresh = 0;
    let draft = null, opening = null, notice = null;
    const freshStyle = () => ({ shape: 'square', colour: 'red', pattern: 'solid', ribbon: 'classic' });
    const PER_PAGE = 9;

    const V = createView(ctx, {
      gesture() {
        sound.unlock();
        if (!started) { started = true; ctx.platform.start(); store.register().catch(() => { registerLater = true; }); }
      },
      act: name => { const f = acts[name]; if (f) f(); },
      style: setStyle, pick: pickCommunity,
      message(v) { draft.message = v; paintMessage(); },
      to(v) { if (v !== draft.to) { draft.to = v; draft.person = null; error('msg', ''); } paintMessage(); paintTag(); }
    });
    let registerLater = false;
    ctx.onDestroy(() => { dead = true; if (scene) scene.dispose(); });

    // ---- framing ---------------------------------------------------------------------------
    const shots = {
      land: { c: [0, 2.98, 0], w: 5.75, h: 7.5, pitch: .10, haze: 0, rect: () => V.space('land') },
      make: { c: [0, .66, STAGE[2]], w: 2.0, h: 1.92, pitch: .27, haze: .42, pool: 1, rect: () => V.space('make') },
      msg: { c: [0, .66, STAGE[2]], w: 2.0, h: 1.92, pitch: .27, haze: .42, pool: 1, rect: () => V.space('msg') },
      send: { c: [0, .66, STAGE[2]], w: 2.3, h: 2.2, pitch: .24, haze: .45, pool: 1, rect: () => V.space('send') },
      open: { c: [0, .72, STAGE[2]], w: 2.5, h: 2.7, pitch: .30, haze: .55, pool: 1, rect: () => V.space('open') },
      read: { c: [0, .52, STAGE[2]], w: 2.4, h: 1.75, pitch: .34, haze: .55, pool: 1, rect: () => V.space('read', '.box') }
    };
    const findShot = (cols, rows) => ({ c: [0, .5, STAGE[2]], w: 1.62 * Math.max(2, cols) - .1, h: 2.62 * Math.max(1, rows) * Math.sin(.62) + .95, pitch: .62, haze: .45, pool: 1, rect: () => V.space('find') });
    const bareShot = Object.assign({}, shots.land, { rect: () => V.space('find') });
    function go(name, shot, ms) { V.show(name); if (scene) scene.show(shot || shots[name], ms); }

    // ---- landing ---------------------------------------------------------------------------
    function paintLanding() {
      const L = V.screens.land, open = store.community().open.length, mail = store.waiting();
      const quiet = notice && (notice.keep || Date.now() - noticeAt < 7000);
      if (notice && !quiet) notice = null;
      V.text(V.$('h1', L), notice ? notice.text : 'A little something for someone.'); V.$('h1', L).classList.toggle('said', !!notice);
      const sub = V.$('.sub', L);
      if (notice && notice.share) {
        if (!sub.firstElementChild) sub.innerHTML = '<button class="share" data-act="share"></button>';
        V.text(sub.firstElementChild, `Let @${notice.share} know`);
      } else V.text(sub, notice ? '' : mail.length > 1 ? `There are ${mail.length} gifts here for you.` : mail.length ? 'There’s a gift here for you.' : 'Make a gift. Share a little joy.');
      const link = V.$('.link', L);
      const text = loadFailed && !loaded ? 'Gifts couldn’t load|Try again' : 'Discover gifts|' + (loaded && open ? `${open} waiting` : '');
      if (link.dataset.t !== text) { link.dataset.t = text; const [a, b] = text.split('|'); link.textContent = a; if (b) { const s = document.createElement('span'); s.textContent = b; link.append(s); } }
    }
    function paintMailLabel() {
      const el = V.$('.foryou'), show = V.current === 'land' && scene && scene.mail && !busy;
      el.classList.toggle('on', !!show); el.style.pointerEvents = show ? '' : 'none'; el.tabIndex = show ? 0 : -1;
      if (!show) return;
      const b = scene.screenBox(scene.mail.gift), w = Math.max(56, b.w), h = Math.max(56, b.h);
      el.style.cssText = `left:${b.x + b.w / 2 - w / 2}px;top:${b.y + b.h / 2 - h / 2}px;width:${w}px;height:${h}px`;
      V.text(V.$('span', el), 'For you');
    }
    function syncScene() {
      if (!scene) return;
      scene.syncPile(store.community().all);
      scene.setMail(store.waiting()[0] || null);
    }
    let refreshing = null;
    function refresh() {
      if (refreshing) return refreshing;
      lastRefresh = Date.now();
      refreshing = store.refresh().then(() => { loaded = true; loadFailed = false; }, () => { loadFailed = true; }).then(() => {
        refreshing = null; if (dead) return;
        if (registerLater) { registerLater = false; store.register().catch(() => { registerLater = true; }); }
        if (!busy) syncScene();
        if (V.current === 'land') paintLanding();
        if (V.current === 'find' && !busy) paintFind();
      });
      return refreshing;
    }
    function toLanding(ms) {
      page = 0; opening = null; V.$('.card').classList.remove('up');
      if (scene) { scene.removeHero(); scene.clearShelf(); scene.hurry = false; }
      syncScene(); scene.tuck(false); paintLanding(); go('land', null, ms); refresh();
    }
    const say = (text, extra) => { notice = Object.assign({ text }, extra); noticeAt = Date.now(); };

    // ---- making ----------------------------------------------------------------------------
    function begin(mode) {
      if (busy) return; notice = null;
      if (!draft || draft.mode !== mode) draft = { mode, id: store.newGiftId(), status: 'draft', style: draft ? draft.style : freshStyle(), message: draft ? draft.message : '', to: '', person: null, anonymous: !store.username(), tried: false };
      scene.makeHero(draft.style); sound.paper(); V.style(draft.style); go('make');
    }
    function setStyle(k, v) {
      if (!draft || draft.style[k] === v) return;
      draft.style = Object.assign({}, draft.style, { [k]: v }); V.style(draft.style); scene.restyle(draft.style, k);
      if (k === 'ribbon') sound.ribbon(); else sound.paper(); haptic('light'); ctx.platform.interact({ type: 'customise', part: k });
    }
    const direct = () => draft.mode === 'direct';
    function toMessage() {
      const S = V.screens.msg; V.area.value = draft.message; V.to.value = draft.to; V.area.placeholder = direct() ? 'Something only they will read' : 'A wish for whoever finds this';
      V.$('.only-direct', S).style.display = direct() ? '' : 'none';
      error('msg', ''); paintMessage(); paintTag(); go('msg');
    }
    function paintMessage() {
      const S = V.screens.msg, name = store.username();
      V.text(V.$('.count', S), `${draft.message.length}/${MAX_MESSAGE}`);
      V.text(V.$('.who', S), draft.anonymous || !name ? 'Someone from Plethora' : '@' + name);
      const t = V.$('.tog', S); t.style.display = name ? '' : 'none'; t.setAttribute('aria-checked', String(draft.anonymous));
      V.$('.btn', S).disabled = busy || !cleanMessage(draft.message) || (direct() && !cleanName(draft.to));
    }
    function paintTag() { if (scene && scene.hero) scene.hero.setTag(direct() ? (cleanName(draft.to) ? '@' + (draft.person ? draft.person.name : cleanName(draft.to)) : 'for you') : 'for someone'); }
    function error(where, text, action, label) {
      const el = V.$('.err', V.screens[where]); el.textContent = text;
      if (action) { const b = document.createElement('button'); b.dataset.act = action; b.textContent = label; el.append(' ', b); }
    }
    async function wrapUp() {
      if (busy) return; error('msg', '');
      if (direct() && !draft.person) {
        const b = V.$('.btn', V.screens.msg), asked = draft; busy = true; b.disabled = true; V.text(b, 'Finding them');
        try { const p = await store.findPerson(draft.to); if (dead || draft !== asked) return; draft.person = p; draft.to = '@' + p.name; }
        catch (e) {
          if (dead) return; const who = '@' + cleanName(draft.to);
          if (e.code === 'self') error('msg', 'That’s you. Pick someone else to surprise.');
          else if (e.code === 'not-found') error('msg', `${who} hasn’t visited this room yet, so we can’t deliver it.`, 'invite', 'Invite them');
          else error('msg', 'We couldn’t look them up. Try again in a moment.');
          return;
        } finally { busy = false; V.text(b, 'Wrap it up'); if (!dead) paintMessage(); }
      }
      sound.ribbon(); haptic('light'); paintTag();
      const S = V.screens.send;
      V.text(V.$('h2', S), direct() ? 'Ready to make someone’s day?' : 'Leave a little joy for someone.');
      V.text(V.$('.to', S), direct() ? 'To @' + draft.person.name : ''); V.$('.to', S).style.display = direct() ? '' : 'none';
      V.text(V.$('.btn', S), direct() ? 'Send gift' : 'Place gift'); V.$('.btn', S).classList.toggle('g', !direct());
      error('send', ''); go('send');
    }
    async function deliver() {
      if (busy || !draft) return; busy = true;
      const S = V.screens.send, b = V.$('.btn', S), back = V.$('.back', S), d = draft; b.disabled = back.disabled = true; V.text(b, direct() ? 'Sending' : 'Placing'); error('send', '');
      try { await (direct() ? store.sendDirect(d, d.person, d.tried) : store.placeCommunity(d, d.tried)); }
      catch (e) {
        d.tried = true; busy = false; if (dead) return;
        b.disabled = back.disabled = false; V.text(b, 'Try again');
        error('send', 'That didn’t go through. Your gift is still here.'); haptic('warning'); return;
      }
      if (dead) return;
      const wasDirect = direct(); draft = null;
      haptic('success'); ctx.platform.interact({ type: wasDirect ? 'gift_sent' : 'gift_placed' }); ctx.platform.milestone(wasDirect ? 'gift_sent' : 'gift_placed');
      if (wasDirect) say('Your little something is on its way.', { keep: true, share: d.anonymous ? null : d.person.name });
      else say('Your gift is now part of the Christmas collection.');
      paintLanding(); V.show(null); scene.show(shots.land, wasDirect ? 1500 : 1700);   // the words wait for the gift to arrive
      await (wasDirect ? scene.heroAway() : scene.heroToPile(d.id)); sound.chime();
      b.disabled = back.disabled = false; busy = false; if (dead) return;
      noticeAt = Date.now(); syncScene(); paintLanding(); V.show('land');
    }

    // ---- discovering -------------------------------------------------------------------------
    async function toFind(message) {
      if (busy) return; notice = null;
      go('find', findShot(3, 3)); V.$('.hits').innerHTML = ''; scene.clearShelf(); V.$('[data-act=more]').style.display = 'none';
      if (!loaded || Date.now() - lastRefresh > 4000) {
        V.text(V.$('h2', V.screens.find), 'Someone left these.'); V.text(V.$('.sub', V.screens.find), 'Looking under the tree');
        await refresh(); if (dead || V.current !== 'find') return;
      }
      paintFind(message, true);
    }
    let shelfKey = '';
    function paintFind(message, force) {
      const S = V.screens.find, all = store.community(), open = all.open, more = V.$('[data-act=more]');
      const pages = Math.max(1, Math.ceil(open.length / PER_PAGE)); page %= pages;
      const now = open.slice(page * PER_PAGE, page * PER_PAGE + PER_PAGE), key = now.map(g => g.id).join();
      if (!force && key === shelfKey && !message) return;
      shelfKey = key;
      const mine = all.all.length - open.length;
      if (!loaded) { V.text(V.$('h2', S), 'We can’t reach the tree.'); V.text(V.$('.sub', S), 'Check your connection and try again.'); more.style.display = ''; V.text(more, 'Try again'); }
      else if (!open.length) {
        V.text(V.$('h2', S), mine ? 'Just yours, for now.' : 'Nothing to open yet.');
        V.text(V.$('.sub', S), message || (mine ? 'It’s waiting for someone else to find it.' : 'Be the first to leave something under the tree.'));
        more.style.display = mine ? 'none' : ''; V.text(more, 'Leave a community gift');
      } else {
        V.text(V.$('h2', S), 'Someone left these.'); V.text(V.$('.sub', S), message || 'Pick one. Once it’s opened, it’s yours alone.');
        more.style.display = pages > 1 ? '' : 'none'; V.text(more, 'Show others');
      }
      const { cols, rows } = scene.fillShelf(now); V.near(now.length > 0); scene.tuck(now.length > 0); scene.show(now.length ? findShot(cols, rows) : bareShot, now.length ? 500 : 800);
      V.$('.hits').innerHTML = now.map((g, i) => `<button class="hit" data-gift="${g.id}" aria-label="Open gift ${i + 1}: ${g.style.shape} box in ${COLOUR_NAMES[g.style.colour].toLowerCase()}"></button>`).join('');
    }
    function placeHits() {
      if (V.current !== 'find' || !scene.shelf.length) return;
      const els = V.$('.hits').children;
      scene.shelf.forEach((e, i) => { const b = scene.screenBox(e.gift), el = els[i], w = Math.max(56, b.w); if (el) el.style.cssText = `left:${b.x + (b.w - w) / 2}px;top:${b.y}px;width:${w}px;height:${b.h}px`; });   // slim presents still get a full fingertip
    }
    function more() {
      if (!loaded) { loadFailed = false; return toFind(); }
      if (!store.community().open.length) return begin('community');
      page++; sound.paper(); paintFind(null, true);
    }
    function pickCommunity(id) { const e = scene.shelf.find(x => x.id === id); if (e && !busy) unwrap({ id, kind: 'community' }, () => scene.shelfToStage(id), 'find'); }
    function openMail() { const g = store.waiting()[0]; if (g && !busy && scene.mail && scene.mail.id === g.id) unwrap(g, () => scene.mailToStage(), 'land'); }

    async function unwrap(gift, move, origin) {
      busy = true; notice = null; const me = opening = { gift, origin, skip: false };
      const skip = V.$('.skip'); skip.disabled = false; skip.style.opacity = 1;
      sound.paper(); haptic('light'); V.$('.hits').innerHTML = ''; go('open', null, 760);
      const asked = store.open(gift).then(r => ({ r }), e => ({ e }));
      const moved = move();
      const [{ r, e }] = await Promise.all([asked, moved]);
      if (dead) return;
      if (e) {
        busy = false; scene.hurry = false; haptic('warning'); scene.removeHero();
        if (origin === 'land') { say(e.code === 'taken' ? 'That one’s already open.' : 'We couldn’t open it just now.'); return toLanding(); }
        loaded = loaded && e.code === 'taken';
        go('find', findShot(3, 3)); await refresh(); if (dead || V.current !== 'find') return;
        return paintFind(e.code === 'taken' ? 'Someone got to that one first. Try another.' : 'We couldn’t open that one. Try again.', true);
      }
      await scene.unwrap(() => { if (!me.skip) sound.ribbon(); }, () => { if (!me.skip) sound.lid(); });
      if (dead) return;
      skip.disabled = true; skip.style.opacity = 0; scene.hurry = false;
      const S = V.screens.read, card = V.$('.card', S), n = r.message.length + (r.message.match(/\n/g) || []).length * 26;
      card.className = 'card' + (n > 170 ? ' l' : n > 80 ? ' m' : '');
      V.text(V.$('p', card), r.message); V.text(V.$('cite', card), r.from ? '— @' + r.from : '— Someone from Plethora');
      const done = V.$('.btn', S); V.text(done, origin === 'find' ? 'Back to the gifts' : 'Back to the tree'); done.classList.remove('on');
      go('read', null, 720); void card.offsetWidth; card.classList.add('up'); done.classList.add('on');
      sound.reveal(); haptic('success'); card.focus({ preventScroll: true });
      ctx.platform.interact({ type: 'gift_opened' }); ctx.platform.milestone('gift_opened');
      busy = false;
      store.finish(gift).catch(err => ctx.platform.error({ stage: 'finish', message: String(err && err.code) }));
    }
    function doneReading() {
      const origin = opening && opening.origin; opening = null; V.$('.card').classList.remove('up'); scene.removeHero(); sound.paper();
      if (origin === 'find') toFind(); else toLanding();
    }

    const share = (title, text) => { try { ctx.share({ sceneId: 'gift-room', title, text, captureMode: 'none' }); } catch (e) { /* host without sharing */ } };
    const acts = {
      mute() { V.mute(sound.toggle()); },
      direct() { begin('direct'); }, community() { begin('community'); },
      discover() { if (loadFailed && !loaded) { loadFailed = false; V.$('.land .link').textContent = 'Discover gifts'; V.$('.land .link').dataset.t = ''; refresh(); } else { sound.paper(); toFind(); } },
      mail: openMail, more, skip() { if (opening) { opening.skip = true; scene.hurry = true; } }, done: doneReading,
      continue() { sound.paper(); toMessage(); }, wrap: wrapUp, deliver,
      anon() { draft.anonymous = !draft.anonymous; paintMessage(); haptic('light'); },
      share() { if (notice && notice.share) share('A gift is waiting', `@${notice.share}, there’s a little something for you in The Christmas Gift Room.`); },
      invite() { share('The Christmas Gift Room', `@${cleanName(draft.to)}, step into The Christmas Gift Room so I can leave a gift for you.`); },
      back() {
        if (busy) return; sound.paper();
        if (V.current === 'make' || V.current === 'find') toLanding();
        else if (V.current === 'msg') { if (scene.hero) scene.hero.setTag(null); go('make'); }
        else if (V.current === 'send') { paintMessage(); go('msg'); }
      },
      reload() { load(); }
    };

    // ---- start ---------------------------------------------------------------------------------
    const insets = () => V.insets(ctx.contentSafeArea ?? ctx.safeArea ?? { top: 0, bottom: 120 }, ctx.height);
    V.mute(sound.muted); insets(); paintLanding(); V.show('land');
    const fonts = Promise.allSettled([
      ctx.loadFont('DM Serif Display', 'dm-serif-display', '1.0.0', { weight: '400' }), ctx.loadFont('Nunito Sans', 'nunito-sans', '1.0.0', { weight: '400' }), ctx.loadFont('Nunito Sans', 'nunito-sans', '1.0.0', { weight: '700' })
    ]);
    let ready = false, looping = false;
    async function load() {
      V.show('land'); let stage = 'library'; for (const b of V.screens.land.querySelectorAll('button')) b.disabled = true;
      try {
        const THREE = await ctx.importModule('three', '0.164.1'); if (dead) return;
        await fonts; if (dead) return;
        stage = 'renderer'; scene = createScene(THREE, canvas, { still, raster });
        scene.resize(ctx.width, ctx.height, ctx.nativeDpr || ctx.dpr); scene.syncPile([]); scene.show(shots.land);
        stage = 'first frame'; scene.frame(16);
      } catch (e) {
        ctx.platform.error({ stage, message: String(e && e.message || e) }); scene = null; V.show('fatal');
        if (!ready) { ready = true; ctx.markVisualReady('error'); ctx.platform.ready(); } return;
      }
      for (const b of V.screens.land.querySelectorAll('button')) b.disabled = false;
      if (!ready) { ready = true; ctx.markVisualReady('tree'); ctx.platform.ready(); }
      if (!looping) { looping = true; ctx.game.loop({ update(dt) { if (!scene || dead) return; scene.frame(dt); paintMailLabel(); placeHits(); } }); }
      refresh();
    }
    ctx.onResize(({ width, height, nativeDpr }) => { insets(); if (scene) scene.resize(width, height, nativeDpr); });
    // Tapping the presents themselves opens the collection too.
    ctx.input.on(canvas, 'tap', p => { if (V.current === 'land' && !busy && scene) { const r = V.space('land'); if (p.y > r.y + r.h * .72 && p.y < r.y + r.h) { V.root && sound.unlock(); acts.discover(); } } });
    ctx.interval(() => {
      if (dead || !scene) return;
      if (V.current === 'land') paintLanding();
      if (!busy && (V.current === 'land' || V.current === 'find') && Date.now() - lastRefresh > 30000) refresh();
    }, 2000);
    await load();
  }
};

})();
