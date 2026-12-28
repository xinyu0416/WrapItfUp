module stage(input wire [7:0] din, output wire [7:0] dout);
assign dout = din;
endmodule
module stat(input wire [15:0] payload, output wire ok);
assign ok = |payload;
endmodule
module sys_top(input wire [15:0] data, output wire [15:0] result, output wire flag);
wire [7:0] tmp, lo, hi;
stage u_sync (.din(data[7:0]), .dout(tmp));
stage u_mid0 (.din(tmp), .dout(lo));
stage u_mid1 (.din(data[15:8]), .dout(hi));
stat u_stat (.payload({hi, lo}), .ok(flag));
assign result = {hi, lo};
endmodule
