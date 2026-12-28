module link(input a, output b);assign b=a; endmodule
module demo(input i,output o);
`ifdef ASIC
link a(i,o);
`else
link b(i,o);
`endif
link after_block(i,);endmodule