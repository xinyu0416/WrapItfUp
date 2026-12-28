module link(input a, output b);assign b=a; endmodule
module demo(input i,output o); link u1(i,x); link u2(x,o);endmodule