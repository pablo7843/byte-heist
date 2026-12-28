/* Code on the first page, data on the second. The whole image can be moved: that is what ASLR does. */
ENTRY(_start)
SECTIONS {
  . = 0;
  .text : { *(.start) *(.text*) }
  . = 0x1000;
  .data : { *(.rodata*) *(.srodata*) *(.data*) *(.sdata*) *(.bss*) *(.sbss*) }
  /DISCARD/ : { *(.eh_frame*) *(.comment) *(.riscv.attributes) *(.note*) }
}
