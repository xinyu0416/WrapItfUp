module a #(parameter DATA_W=64)(input wire clk, output wire st_valid, input wire st_ready, output wire [DATA_W-1:0] st_data); endmodule
module b #(parameter W=64)(input wire clk, input wire wr_valid, output wire wr_ready, input wire [W-1:0] wr_data); endmodule
module tp(input wire clk);
  wire st_valid, st_ready; wire [127:0] st_data;
  a #(.DATA_W(128)) u_a(.clk(clk), .st_valid(st_valid), .st_ready(st_ready), .st_data(st_data));
  b #(.W(128)) u_b(.clk(clk), .wr_valid(st_valid), .wr_ready(st_ready), .wr_data(st_data));
endmodule

