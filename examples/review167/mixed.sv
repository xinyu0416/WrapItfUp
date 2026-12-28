module link(input a, output b);assign b=a; endmodule
module special(input pkg::sample_t din, output logic [7:0] dout); endmodule
module demo(input i,output [7:0] o);wire t; link u(i,t);special v(.din(t),.dout(o));endmodule