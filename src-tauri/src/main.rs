#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

fn main() {
    if !dyo_lib::run_cli() {
        dyo_lib::run();
    }
}
