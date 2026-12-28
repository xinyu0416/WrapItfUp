module a #(parameter DATA_W=64)(input wire clk, output wire st_valid, input wire st_ready, output wire [DATA_W-1:0] st_data); endmodule
module b #(parameter W=64)(input wire clk, input wire wr_valid, output wire wr_ready, input wire [W-1:0] wr_data); endmodule
module tp(input wire clk);
  wire v, r; wire [63:0] d;
  a u_a(.clk(clk), .st_valid(v), .st_ready(r), .st_data(d));
  b u_b(.clk(clk), .wr_valid(v), .wr_ready(r), .wr_data(d));
endmodule

