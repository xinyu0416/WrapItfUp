module link(input a, output b);assign b=a; endmodule
module demo(input i,output o);
 wire t,s;
 link good_a(.a(i), .b(t));
 always @(*) begin if(i) begin s=t; end else s=0; end
 generate if(1) begin:g link hidden(.a(i),.b());end endgenerate
 link good_b(s,o);
 absent other(.foo(t),.bar(s));
endmodule