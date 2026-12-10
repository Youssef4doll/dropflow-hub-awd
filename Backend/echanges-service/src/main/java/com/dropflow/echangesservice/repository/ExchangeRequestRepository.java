package com.dropflow.echangesservice.repository;

import com.dropflow.echangesservice.entity.ExchangeRequest;
import com.dropflow.echangesservice.entity.enums.ExchangeStatus;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;

import java.util.Collection;

public interface ExchangeRequestRepository
        extends JpaRepository<ExchangeRequest, Long>, JpaSpecificationExecutor<ExchangeRequest> {

    /** Duplicate guard: is there already an open request for this order line? */
    boolean existsByOrderIdAndProductIdAndStatusIn(String orderId, String productId,
                                                  Collection<ExchangeStatus> statuses);
}
