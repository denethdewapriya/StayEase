package com.hotel.RuSiri.Controller.Payment;

import com.hotel.RuSiri.DTO.Payment.PaymentRequestDTO;
import com.hotel.RuSiri.DTO.Payment.PaymentResponseDTO;
import com.hotel.RuSiri.Service.Payment.PaymentService;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/payments")
public class PaymentController {

    private final PaymentService paymentService;

    public PaymentController(PaymentService paymentService) {
        this.paymentService = paymentService;
    }

    // MAKE PAYMENT (CREATE)
    @PostMapping
    @PreAuthorize("hasRole('USER')")
    public ResponseEntity<PaymentResponseDTO> pay(@RequestBody PaymentRequestDTO dto) {
        return ResponseEntity.ok(paymentService.makePayment(dto));
    }

    // PAYMENTS OF ONE RESERVATION (owner or admin)
    @PreAuthorize("hasAnyRole('USER','ADMIN')")
    @GetMapping("/reservation/{id}")
    public ResponseEntity<List<PaymentResponseDTO>> getByReservation(@PathVariable Long id) {
        return ResponseEntity.ok(paymentService.getPaymentByReservation(id));
    }

    // MY PAYMENTS
    @PreAuthorize("hasRole('USER')")
    @GetMapping("/my")
    public ResponseEntity<List<PaymentResponseDTO>> getMine() {
        return ResponseEntity.ok(paymentService.getMyPayments());
    }

    // ALL PAYMENTS (ADMIN)
    @PreAuthorize("hasRole('ADMIN')")
    @GetMapping
    public ResponseEntity<List<PaymentResponseDTO>> getAll() {
        return ResponseEntity.ok(paymentService.getAllPayments());
    }

    // DELETE PAYMENT (ADMIN)
    @DeleteMapping("/{id}")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<Map<String, String>> deletePayment(@PathVariable Long id) {
        paymentService.deletePayment(id);
        return ResponseEntity.ok(Map.of("message", "Payment deleted successfully"));
    }
}
