module ingress (
  input wire clk_axi,
  input wire rst_n,
  output wire m_valid,
  input wire m_ready,
  output wire [63:0] m_data,
  output wire m_last,
  input wire in_valid,
  input wire [63:0] in_data,
  output wire in_ready,
  input wire in_last
);
endmodule

module decode_pkt (
  input wire clk_axi,
  input wire rst_n,
  input wire s_valid,
  output wire s_ready,
  input wire [63:0] s_data,
  input wire s_last,
  output wire m_valid,
  input wire m_ready,
  output wire [63:0] m_data,
  output wire m_last,
  input wire enable,
  input wire [7:0] mask
);
endmodule

module elastic (
  input wire clk_axi,
  input wire rst_n,
  input wire s_valid,
  output wire s_ready,
  input wire [63:0] s_data,
  input wire s_last,
  output wire m_valid,
  input wire m_ready,
  output wire [63:0] m_data,
  output wire [3:0] level,
  input wire [3:0] threshold
);
endmodule

module egress (
  input wire clk_axi,
  input wire rst_n,
  input wire s_valid,
  output wire s_ready,
  input wire [63:0] s_data,
  output wire [63:0] out_data,
  output wire out_valid,
  input wire out_ready
);
endmodule
