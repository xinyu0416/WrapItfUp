module src(input wire clk, output wire q, output wire [7:0] d); endmodule
module dst(input wire clk, input wire rst_n, input wire en, input wire [7:0] din); endmodule
module t_and(input wire clk, input wire rst_n, input wire sel);
  wire q0, q1; wire [7:0] d0, d1;
  src u_a(.clk(clk), .q(q0), .d(d0));
  src u_b(.clk(clk), .q(q1), .d(d1));
  dst u_c(.clk(clk), .rst_n(rst_n), .en(q0), .din(sel ? d0 : d1));
endmodule

